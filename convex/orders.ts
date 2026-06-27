import { query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Order read for the confirmation/proof page (B5, pages 1.4 / 2.4).
 *
 * Reactive: the page subscribes to this while the webhook fulfills the order, so it
 * flips from "confirming…" (pending_payment) to "paid" with the order number live —
 * no refresh. v1 returns the order by id (the buyer holds it); owner/cross-user
 * authorization tightens in later slices.
 */
export const get = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return null;
    const shipment = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .first();
    // Digital access grant (FR-13). NOTE (skeleton): exposed by orderId, which the buyer
    // holds; a hardened build would also check the session here.
    const grant = await ctx.db
      .query("grants")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .first();
    return {
      _id: order._id,
      status: order.status,
      orderNumber: order.orderNumber ?? null,
      grant: grant ? { assetRef: grant.assetRef, status: grant.status } : null,
      lines: order.lines.map((l) => ({
        unitPrice: l.unitPrice,
        currency: l.currency,
        quantity: l.quantity,
      })),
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
