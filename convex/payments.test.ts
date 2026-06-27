/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

// Stub the Bot API so scheduled auto-refunds (and the outbox) don't make network calls.
vi.mock("./telegram", () => ({
  refundStarPayment: vi.fn(async () => true),
  sendMessage: vi.fn(async () => ({})),
  createStarsInvoiceLink: vi.fn(async () => "https://t.me/invoice/mock"),
  answerPreCheckoutQuery: vi.fn(async () => true),
}));

/** Count payment rows for an order in a given status. */
const refundedCount = (t: ReturnType<typeof convexTest>, orderId: Id<"orders">) =>
  t.run(async (ctx) => {
    const rows = await ctx.db.query("payments").collect();
    return rows.filter((p) => p.orderId === orderId && p.status === "refunded").length;
  });

// Discover all Convex modules for the in-memory test runtime (excludes *.test.ts / *.d.ts).
const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

/** Seed a shop + counter(1000) + user + one digital product. */
async function setupShop(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", {
      name: "Test Shop",
      currency: "XTR",
      providerPack: "generic",
    });
    await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });
    const userId = await ctx.db.insert("users", { telegramId: "42" });
    const productId = await ctx.db.insert("products", {
      shopId,
      name: "Digital Good",
      description: "test",
      type: "digital",
      price: 50,
      currency: "XTR",
      galleryImages: [],
      digitalAsset: "https://example.com/download",
      isActive: true,
    });
    return { shopId, userId, productId };
  });
}

/** Add a pending Stars order (digital). */
async function addPendingOrder(
  t: ReturnType<typeof convexTest>,
  shopId: Id<"shops">,
  userId: Id<"users">,
  productId: Id<"products">,
  nonce: string,
  total = 50,
  currency = "XTR",
) {
  return await t.run(async (ctx) => {
    return await ctx.db.insert("orders", {
      shopId,
      userId,
      status: "pending_payment",
      lines: [{ productId, type: "digital" as const, unitPrice: total, currency, quantity: 1 }],
      total,
      currency,
      paymentNonce: nonce,
    });
  });
}

// Small test datasets: collect the whole table and filter in JS (avoids index typing).
async function countByOrder(
  t: ReturnType<typeof convexTest>,
  table: "payments" | "grants",
  orderId: Id<"orders">,
): Promise<number> {
  return await t.run(async (ctx) => {
    const rows = await ctx.db.query(table).collect();
    return rows.filter((r) => r.orderId === orderId).length;
  });
}

const countNotifications = (t: ReturnType<typeof convexTest>): Promise<number> =>
  t.run(async (ctx) => (await ctx.db.query("notifications").collect()).length);

describe("FR-10 / NFR-1 — exactly-once Stars fulfillment", () => {
  test("active digital products without an asset cannot create a pending order", async () => {
    const t = convexTest(schema, modules);
    const { shopId } = await setupShop(t);
    const productId = await t.run((ctx) =>
      ctx.db.insert("products", {
        shopId,
        name: "Broken Digital",
        description: "missing asset",
        type: "digital",
        price: 10,
        currency: "XTR",
        galleryImages: [],
        isActive: true,
      }),
    );

    await expect(
      t.mutation(internal.payments.createPendingOrder, {
        telegramId: "42",
        productId,
        quantity: 1,
        nonce: "n-missing",
      }),
    ).rejects.toThrow("not ready");
  });

  test("happy path: pending → paid, order #1001, payment + grant + notification once", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderId = await addPendingOrder(t, shopId, userId, productId, "n1");

    const res = await t.mutation(internal.payments.fulfillStars, {
      orderId,
      nonce: "n1",
      chargeId: "charge_1",
      amount: 50,
      currency: "XTR",
    });

    expect(res.status).toBe("paid");
    expect(res.status === "paid" && res.orderNumber).toBe(1001);

    const order = await t.run((ctx) => ctx.db.get(orderId));
    expect(order?.status).toBe("paid");
    expect(order?.orderNumber).toBe(1001);

    expect(await countByOrder(t, "payments", orderId)).toBe(1);
    expect(await countByOrder(t, "grants", orderId)).toBe(1);
    expect(await countNotifications(t)).toBe(1);
  });

  test("duplicate webhook (same charge id) is a no-op — one order, one payment, one DM", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderId = await addPendingOrder(t, shopId, userId, productId, "n1");

    const args = { orderId, nonce: "n1", chargeId: "charge_1", amount: 50, currency: "XTR" } as const;
    const first = await t.mutation(internal.payments.fulfillStars, args);
    const second = await t.mutation(internal.payments.fulfillStars, args);

    expect(first.status).toBe("paid");
    expect(second.status).toBe("duplicate_noop");

    const order = await t.run((ctx) => ctx.db.get(orderId));
    expect(order?.orderNumber).toBe(1001); // not bumped twice
    expect(await countByOrder(t, "payments", orderId)).toBe(1);
    expect(await countByOrder(t, "grants", orderId)).toBe(1);
    expect(await countNotifications(t)).toBe(1);
  });

  test("two DISTINCT charges on one order: exactly one paid, the other auto-refunded", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderId = await addPendingOrder(t, shopId, userId, productId, "n1");

    const [r1, r2] = await Promise.all([
      t.mutation(internal.payments.fulfillStars, {
        orderId, nonce: "n1", chargeId: "charge_A", amount: 50, currency: "XTR",
      }),
      t.mutation(internal.payments.fulfillStars, {
        orderId, nonce: "n1", chargeId: "charge_B", amount: 50, currency: "XTR",
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual(["auto_refunded_duplicate", "paid"]);

    const order = await t.run((ctx) => ctx.db.get(orderId));
    expect(order?.status).toBe("paid");
    expect(order?.orderNumber).toBe(1001); // a single order number, not two

    // both charges recorded, but only ONE grant + ONE confirmation
    // (the duplicate is scheduled for auto-refund — see markPaymentRefunded test)
    expect(await countByOrder(t, "payments", orderId)).toBe(2);
    expect(await countByOrder(t, "grants", orderId)).toBe(1);
    expect(await countNotifications(t)).toBe(1);

    const refundJobs = await t.run((ctx) => ctx.db.query("refundJobs").collect());
    expect(refundJobs).toHaveLength(1);
    expect(refundJobs[0].status).toBe("queued");
  });

  test("auto-refund queue drains succeeded charges and marks the job complete", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderId = await addPendingOrder(t, shopId, userId, productId, "n1");

    await t.mutation(internal.payments.fulfillStars, {
      orderId, nonce: "bad", chargeId: "charge_bad_nonce", amount: 50, currency: "XTR",
    });

    const queued = await t.run((ctx) => ctx.db.query("refundJobs").collect());
    expect(queued).toHaveLength(1);
    expect(queued[0].status).toBe("queued");

    await t.action(internal.payments.drainAutoRefunds, {});

    const drained = await t.run((ctx) => ctx.db.query("refundJobs").collect());
    expect(drained[0].status).toBe("succeeded");
    expect(await refundedCount(t, orderId)).toBe(1);
  });

  test("amount mismatch is rejected (auto-refunded) and never marks the order paid", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderId = await addPendingOrder(t, shopId, userId, productId, "n1", 50);

    const res = await t.mutation(internal.payments.fulfillStars, {
      orderId, nonce: "n1", chargeId: "charge_bad", amount: 40, currency: "XTR",
    });

    expect(res.status).toBe("auto_refunded_mismatch");
    const order = await t.run((ctx) => ctx.db.get(orderId));
    expect(order?.status).toBe("pending_payment");
    expect(order?.orderNumber).toBeUndefined();
    expect(await countByOrder(t, "grants", orderId)).toBe(0);
  });

  test("markPaymentRefunded flips a succeeded charge to refunded (the auto-refund effect)", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderId = await addPendingOrder(t, shopId, userId, productId, "n1");
    await t.run(async (ctx) => {
      await ctx.db.insert("payments", {
        orderId,
        rail: "stars",
        idempotencyKey: "stars:dup",
        amount: 50,
        currency: "XTR",
        status: "succeeded",
      });
    });

    await t.mutation(internal.payments.markPaymentRefunded, { chargeId: "dup" });

    expect(await refundedCount(t, orderId)).toBe(1);
  });
});

describe("FR-11 — gapless per-Shop order numbers", () => {
  test("sequential fulfillments produce consecutive, gapless numbers", async () => {
    const t = convexTest(schema, modules);
    const { shopId, userId, productId } = await setupShop(t);
    const orderA = await addPendingOrder(t, shopId, userId, productId, "na");
    const orderB = await addPendingOrder(t, shopId, userId, productId, "nb");

    const ra = await t.mutation(internal.payments.fulfillStars, {
      orderId: orderA, nonce: "na", chargeId: "cA", amount: 50, currency: "XTR",
    });
    const rb = await t.mutation(internal.payments.fulfillStars, {
      orderId: orderB, nonce: "nb", chargeId: "cB", amount: 50, currency: "XTR",
    });

    expect(ra.status === "paid" && ra.orderNumber).toBe(1001);
    expect(rb.status === "paid" && rb.orderNumber).toBe(1002);
  });
});
