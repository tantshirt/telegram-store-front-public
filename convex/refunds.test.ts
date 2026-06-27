/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

/** A paid digital order with a succeeded payment + active grant. */
async function setupPaidDigital(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", { name: "S", currency: "XTR", providerPack: "generic" });
    const userId = await ctx.db.insert("users", { telegramId: "42" });
    const productId = await ctx.db.insert("products", {
      shopId, name: "Template", description: "d", type: "digital", price: 50, currency: "XTR", galleryImages: [], isActive: true,
    });
    const orderId = await ctx.db.insert("orders", {
      shopId, userId, status: "paid", orderNumber: 1001,
      lines: [{ productId, type: "digital" as const, unitPrice: 50, currency: "XTR", quantity: 1 }],
      total: 50, currency: "XTR",
    });
    await ctx.db.insert("payments", {
      orderId, rail: "stars", idempotencyKey: "stars:charge_1", amount: 50, currency: "XTR", status: "succeeded",
    });
    const grantId = await ctx.db.insert("grants", { orderId, userId, assetRef: "https://x/file", status: "active" });
    return { orderId, grantId };
  });
}

const order = (t: ReturnType<typeof convexTest>, orderId: Id<"orders">) => t.run((ctx) => ctx.db.get(orderId));
const grantStatus = (t: ReturnType<typeof convexTest>, grantId: Id<"grants">) =>
  t.run(async (ctx) => (await ctx.db.get(grantId))?.status);

describe("FR-17 / FR-13 — owner refund finalize", () => {
  test("refund: order→refunded, payment→refunded, grant revoked, audited, buyer notified", async () => {
    const t = convexTest(schema, modules);
    const { orderId, grantId } = await setupPaidDigital(t);

    await t.mutation(internal.refunds.finalizeRefund, { orderId });

    expect((await order(t, orderId))?.status).toBe("refunded");
    expect(await grantStatus(t, grantId)).toBe("revoked");

    const payments = await t.run((ctx) => ctx.db.query("payments").collect());
    expect(payments.every((p) => p.status === "refunded")).toBe(true);

    const audit = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(audit.some((a) => a.action === "order.refund")).toBe(true);

    const notifs = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(notifs).toHaveLength(1);
  });

  test("refund is idempotent — finalizing twice doesn't double-notify", async () => {
    const t = convexTest(schema, modules);
    const { orderId } = await setupPaidDigital(t);

    await t.mutation(internal.refunds.finalizeRefund, { orderId });
    await t.mutation(internal.refunds.finalizeRefund, { orderId });

    const notifs = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(notifs).toHaveLength(1); // second call was a no-op
  });

  test("TON refund info uses actual paid amount, including overpayment", async () => {
    const t = convexTest(schema, modules);
    const { token, orderId } = await t.run(async (ctx) => {
      const shopId = await ctx.db.insert("shops", { name: "S", currency: "TON", providerPack: "ton" });
      const token = "owner-token";
      await ctx.db.insert("ownerSessions", { shopId, token, expiresAt: Date.now() + 60_000 });
      const userId = await ctx.db.insert("users", { telegramId: "42" });
      const productId = await ctx.db.insert("products", {
        shopId, name: "Tee", description: "d", type: "physical", price: 10, currency: "TON", galleryImages: [], isActive: true,
      });
      const orderId = await ctx.db.insert("orders", {
        shopId,
        userId,
        status: "paid",
        orderNumber: 1001,
        lines: [{ productId, type: "physical" as const, unitPrice: 10, currency: "TON", quantity: 1 }],
        total: 10,
        currency: "TON",
        amountPaidNano: "12000000000",
        payerTonAddress: "EQbuyer",
      });
      await ctx.db.insert("payments", {
        orderId, rail: "ton", idempotencyKey: "ton:tx1", amount: 12, currency: "TON", status: "succeeded",
      });
      return { token, orderId };
    });

    const info = await t.query(api.refunds.getRefundInfo, { token, orderId });

    expect(info?.tonRefundAddress).toBe("EQbuyer");
    expect(info?.tonRefundAmountNano).toBe("12000000000");
    expect(info?.tonRefundAmount).toBe(12);
  });
});
