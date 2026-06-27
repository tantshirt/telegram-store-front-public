import { action, internalMutation, query } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { v } from "convex/values";
import { requireOwner, audit } from "./owner";
import * as telegram from "./telegram";

/**
 * Owner-initiated refund (FR-17, FR-13, NFR-5/11).
 *
 * Refund on the order's ORIGINAL rail; idempotent (re-issuing on a refunded order is a
 * no-op). Stars refunds move money automatically via Telegram. TON refunds are RECORDED
 * here (order → refunded, grant revoked, buyer notified) and the payer address + amount
 * are surfaced for the owner to send back from their wallet — no server-side hot key.
 */

/** Authorize + gather what's needed to refund (rail + external charge id + buyer). */
export const getRefundInfo = query({
  args: { token: v.string(), orderId: v.id("orders") },
  handler: async (ctx, { token, orderId }) => {
    const shopId = await requireOwner(ctx, token);
    const order = await ctx.db.get(orderId);
    if (!order || order.shopId !== shopId) return null;

    const payments = await ctx.db
      .query("payments")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .take(20);
    const paid = payments.find((p) => p.status === "succeeded");
    const user = await ctx.db.get(order.userId);
    const tonRefundAmountNano =
      paid?.rail === "ton"
        ? order.amountPaidNano ?? String(Math.round(paid.amount * 1e9))
        : null;

    return {
      alreadyRefunded: order.status === "refunded",
      refundable: Boolean(paid) && order.status !== "refunded" && order.status !== "cancelled",
      rail: paid?.rail ?? null,
      externalId: paid ? paid.idempotencyKey.split(":")[1] : null,
      buyerTelegramId: user?.telegramId ?? null,
      // For TON: the owner sends the refund back to this address manually.
      tonRefundAddress: order.payerTonAddress ?? null,
      tonRefundAmountNano,
      tonRefundAmount: tonRefundAmountNano ? Number(BigInt(tonRefundAmountNano)) / 1e9 : null,
    };
  },
});

export const refundOrder = action({
  args: { token: v.string(), orderId: v.id("orders") },
  handler: async (ctx, args): Promise<{ status: "refunded" | "already_refunded" | "not_refundable" }> => {
    const info = await ctx.runQuery(api.refunds.getRefundInfo, {
      token: args.token,
      orderId: args.orderId,
    });
    if (!info) return { status: "not_refundable" };
    if (info.alreadyRefunded) return { status: "already_refunded" };
    if (!info.refundable || !info.rail || !info.externalId) return { status: "not_refundable" };

    // Money-moving call on the original rail (NFR-11).
    if (info.rail === "stars") {
      if (!info.buyerTelegramId) return { status: "not_refundable" };
      await telegram.refundStarPayment(info.buyerTelegramId, info.externalId);
    } else if (info.rail === "ton") {
      // TON: no server-side hot wallet — record the refund; the owner sends it back
      // manually to info.tonRefundAddress (surfaced in the dashboard).
    } else {
      return { status: "not_refundable" };
    }

    await ctx.runMutation(internal.refunds.finalizeRefund, { orderId: args.orderId });
    return { status: "refunded" };
  },
});

/** Transactional refund finalize — idempotent (FR-17, FR-13, NFR-5). */
export const finalizeRefund = internalMutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const order = await ctx.db.get(orderId);
    if (!order || order.status === "refunded") return; // idempotent

    // Mark the succeeded payment refunded.
    const payments = await ctx.db
      .query("payments")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .take(20);
    for (const p of payments) {
      if (p.status === "succeeded") await ctx.db.patch(p._id, { status: "refunded" });
    }

    // Revoke any digital access grant (FR-13 — closes the refund-and-keep gap).
    const grants = await ctx.db
      .query("grants")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .take(20);
    for (const g of grants) {
      if (g.status === "active") await ctx.db.patch(g._id, { status: "revoked" });
    }

    await ctx.db.patch(orderId, { status: "refunded" });
    await audit(ctx, order.shopId, "order.refund", `order:${orderId}`);

    const user = await ctx.db.get(order.userId);
    if (user) {
      await ctx.db.insert("notifications", {
        shopId: order.shopId,
        userId: order.userId,
        telegramId: user.telegramId,
        body: `Order #${order.orderNumber ?? ""} was refunded. The funds are on their way back to you.`,
        status: "queued",
        attempts: 0,
        nextAttemptAt: Date.now(),
      });
    }
  },
});
