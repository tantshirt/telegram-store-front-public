/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

vi.mock("./stripe", () => ({
  refundPaymentIntent: vi.fn(async () => ({ id: "re_1" })),
  createCheckoutSession: vi.fn(async () => ({ id: "cs_1", url: "https://stripe/mock" })),
  verifyWebhookSignature: vi.fn(async () => true),
}));

const modules = import.meta.glob("./**/!(*.*.*)*.*s");

async function setupPhysical(t: ReturnType<typeof convexTest>, inventory: number) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", { name: "S", currency: "USD", providerPack: "generic" });
    await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });
    const productId = await ctx.db.insert("products", {
      shopId, name: "Pin", description: "d", type: "physical", price: 10, currency: "USD", galleryImages: [], isActive: true,
    });
    const variantId = await ctx.db.insert("variants", { productId, name: "Standard", priceDelta: 0, inventory });
    return { shopId, productId, variantId };
  });
}

const order = (productId: Id<"products">, variantId: Id<"variants">, nonce: string, quantity = 1) => ({
  telegramId: "42",
  items: [{ productId, variantId, quantity }],
  address: { line1: "1 Main St" },
  nonce,
});

const countActive = (t: ReturnType<typeof convexTest>, variantId: Id<"variants">) =>
  t.run(async (ctx) => {
    const r = await ctx.db.query("reservations").collect();
    return r.filter((x) => x.variantId === variantId && x.status === "active").length;
  });

describe("FR-22 — pricing quote matches the order total", () => {
  test("generic pack: flat delivery, no tax; quote.total == createPhysicalOrder total", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 5); // price 10, qty 2 → subtotal 20

    const q = await t.query(api.products.quote, { subtotal: 20 });
    expect(q).toMatchObject({ deliveryFee: 3, tax: null, total: 23 });

    const created = await t.mutation(
      internal.physical.createPhysicalOrder,
      order(productId, variantId, "n1", 2),
    );
    expect(created.total).toBe(q!.total); // preview is exact, not an estimate
  });

  test("sea pack: 40 delivery + VAT 7% line", async () => {
    const t = convexTest(schema, modules);
    await t.run((ctx) => ctx.db.insert("shops", { name: "S", currency: "THB", providerPack: "sea" }));
    const q = await t.query(api.products.quote, { subtotal: 100 });
    expect(q).toMatchObject({ deliveryFee: 40, tax: { label: "VAT 7%", amount: 7 }, total: 147 });
  });
});

describe("NFR-2 / FR-9 — anti-oversell reservations", () => {
  test("two concurrent checkouts for the last unit: exactly one succeeds", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 1);

    const results = await Promise.allSettled([
      t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "a")),
      t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "b")),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled").length;
    const rejected = results.filter((r) => r.status === "rejected").length;
    expect(fulfilled).toBe(1);
    expect(rejected).toBe(1);

    const orders = await t.run((ctx) => ctx.db.query("orders").collect());
    expect(orders).toHaveLength(1);
    expect(await countActive(t, variantId)).toBe(1); // one hold on the last unit
  });
});

describe("FR-7 / FR-10 — card fulfillment exactly-once", () => {
  test("happy path: commits reservation, decrements inventory, creates shipment + order #1001", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 5);
    const o = await t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "n1", 2));

    const res = await t.mutation(internal.physical.fulfillCard, {
      orderId: o.orderId, nonce: "n1", paymentIntentId: "pi_1", amount: 2300, currency: "usd",
    });

    expect(res.status).toBe("paid");
    expect(res.status === "paid" && res.orderNumber).toBe(1001);

    const variant = await t.run((ctx) => ctx.db.get(variantId));
    expect(variant?.inventory).toBe(3); // 5 − 2

    const shipments = await t.run((ctx) => ctx.db.query("shipments").collect());
    expect(shipments).toHaveLength(1);
    expect(shipments[0].status).toBe("pending");
    expect(await countActive(t, variantId)).toBe(0); // hold committed
  });

  test("duplicate webhook (same payment intent) is a no-op", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 5);
    const o = await t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "n1", 2));
    const args = { orderId: o.orderId, nonce: "n1", paymentIntentId: "pi_1", amount: 2300, currency: "usd" } as const;

    await t.mutation(internal.physical.fulfillCard, args);
    const second = await t.mutation(internal.physical.fulfillCard, args);

    expect(second.status).toBe("duplicate_noop");
    const variant = await t.run((ctx) => ctx.db.get(variantId));
    expect(variant?.inventory).toBe(3); // not decremented twice
  });

  test("second distinct charge on a paid order → auto-refunded", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 5);
    const o = await t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "n1", 1));

    await t.mutation(internal.physical.fulfillCard, {
      orderId: o.orderId, nonce: "n1", paymentIntentId: "pi_1", amount: 1300, currency: "usd",
    });
    const second = await t.mutation(internal.physical.fulfillCard, {
      orderId: o.orderId, nonce: "n1", paymentIntentId: "pi_2", amount: 1300, currency: "usd",
    });

    expect(second.status).toBe("auto_refunded_duplicate");
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("paid"); // unchanged
  });
});

describe("FR-9 — payment after reservation expiry, stock gone → fail-safe refund (no oversell)", () => {
  test("auto-refunds instead of overselling", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 1);
    const o = await t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "n1", 1));

    // Simulate: this order's hold expired/released AND the unit was sold to someone else.
    await t.run(async (ctx) => {
      const holds = await ctx.db.query("reservations").collect();
      for (const h of holds) await ctx.db.patch(h._id, { status: "released" });
      await ctx.db.patch(variantId, { inventory: 0 });
    });

    const res = await t.mutation(internal.physical.fulfillCard, {
      orderId: o.orderId, nonce: "n1", paymentIntentId: "pi_late", amount: 1300, currency: "usd",
    });

    expect(res.status).toBe("auto_refunded_oversold");
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("cancelled"); // never paid → no oversell
    const shipments = await t.run((ctx) => ctx.db.query("shipments").collect());
    expect(shipments).toHaveLength(0);
  });
});
