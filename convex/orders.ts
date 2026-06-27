import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireBuyer } from "./auth";

/**
 * The buyer's own order history (My Orders) — newest first, authenticated by the
 * buyer's session token (see requireBuyer). Each row carries enough to render a
 * rich list without a second fetch: status, number, total, a cover thumbnail +
 * title, item count, and whether it's digital. Reactive — tracking updates live.
 */
export const myOrders = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const userId = await requireBuyer(ctx, token);
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
    return await Promise.all(
      orders
        .map(async (o) => {
          const first = o.lines[0];
          const product = first ? await ctx.db.get(first.productId) : null;
          return {
            _id: o._id,
            orderNumber: o.orderNumber ?? null,
            status: o.status,
            total: o.total,
            currency: o.currency,
            createdAt: o._creationTime,
            title: product?.name ?? "Order",
            thumb: product?.coverImage ? await ctx.storage.getUrl(product.coverImage) : null,
            itemCount: o.lines.reduce((s, l) => s + l.quantity, 0),
            isDigital: o.lines.every((l) => l.type === "digital"),
          };
        }),
    );
  },
});

/**
 * Order read for the confirmation/proof page (B5, pages 1.4 / 2.4).
 *
 * Reactive: the page subscribes to this while the webhook fulfills the order, so it
 * flips from "confirming…" (pending_payment) to "paid" with the order number live —
 * no refresh. The buyer session must own the order; an order id alone is never
 * enough to read digital grants, payment instructions, or shipment tracking.
 */
export const get = query({
  args: { token: v.string(), orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await requireBuyer(ctx, args.token);
    const order = await ctx.db.get(args.orderId);
    if (!order) return null;
    if (order.userId !== userId) return null;
    const shipment = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .first();
    // Digital access grant (FR-13). Ownership is already enforced above
    // (requireBuyer + order.userId check), so the grant belongs to this buyer.
    const grant = await ctx.db
      .query("grants")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .first();
    // Enrich each line with its product name + cover thumbnail for the receipt.
    // (Display only — prices stay the snapshot taken at order time.)
    const lines = await Promise.all(
      order.lines.map(async (l) => {
        const product = await ctx.db.get(l.productId);
        return {
          unitPrice: l.unitPrice,
          currency: l.currency,
          quantity: l.quantity,
          name: product?.name ?? "Item",
          thumb: product?.coverImage ? await ctx.storage.getUrl(product.coverImage) : null,
        };
      }),
    );

    // On-chain payment instructions for the awaiting-payment screen (TON physical rail).
    let tonPayment = null;
    if (
      order.paymentMemo &&
      order.tonAmountNano &&
      (order.status === "pending_payment" || order.status === "underpaid")
    ) {
      const shop = await ctx.db.get(order.shopId);
      tonPayment = {
        address: shop?.tonWallet ?? null,
        amountNano: order.tonAmountNano,
        comment: order.paymentMemo,
        expiresAt: order.paymentExpiresAt ?? null,
        amountPaidNano: order.amountPaidNano ?? "0",
      };
    }

    return {
      _id: order._id,
      status: order.status,
      orderNumber: order.orderNumber ?? null,
      // Only an ACTIVE grant carries the asset payload. A revoked grant (e.g. after a
      // refund, FR-13) reports its status but never re-delivers assetRef — closes the
      // refund-and-keep gap at the API layer, not just in the UI.
      grant: grant
        ? { assetRef: grant.status === "active" ? grant.assetRef : null, status: grant.status }
        : null,
      tonPayment,
      lines,
      total: order.total,
      currency: order.currency,
      shipment: shipment
        ? {
            status: shipment.status,
            trackingUrl: shipment.trackingUrl ?? null,
            carrier: shipment.carrier ?? null,
            podPhoto: shipment.podPhoto ?? null,
            events: shipment.events,
          }
        : null,
    };
  },
});
