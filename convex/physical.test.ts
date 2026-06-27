/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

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

const order = (productId: Id<"products">, variantId: Id<"variants">, _memo?: string, quantity = 1) => ({
  telegramId: "42",
  items: [{ productId, variantId, quantity }],
  address: { line1: "1 Main St" },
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
    const cartQuote = await t.query(api.products.quoteCart, {
      items: [{ productId, variantId, quantity: 2 }],
    });
    expect(cartQuote).toMatchObject({ subtotal: 20, deliveryFee: 3, tax: null, total: 23 });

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
  test("rejects invalid quantities before creating an order or reservation", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 5);

    await expect(
      t.mutation(internal.physical.createPhysicalOrder, order(productId, variantId, "bad", -1)),
    ).rejects.toThrow("Quantity");

    const orders = await t.run((ctx) => ctx.db.query("orders").collect());
    expect(orders).toHaveLength(0);
    expect(await countActive(t, variantId)).toBe(0);
  });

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

  test("duplicate variant lines are summed before availability is checked", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupPhysical(t, 1);

    await expect(
      t.mutation(internal.physical.createPhysicalOrder, {
        telegramId: "42",
        items: [
          { productId, variantId, quantity: 1 },
          { productId, variantId, quantity: 1 },
        ],
        address: { line1: "1 Main St" },
      }),
    ).rejects.toThrow("Only 1 left");

    const orders = await t.run((ctx) => ctx.db.query("orders").collect());
    expect(orders).toHaveLength(0);
    expect(await countActive(t, variantId)).toBe(0);
  });
});

// On-chain fulfillment (TON) — including the post-expiry fail-safe — is covered in
// convex/ton.test.ts, which exercises recordTonPayment (the matcher core).
