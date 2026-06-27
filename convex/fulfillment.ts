import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireOwner, audit } from "./owner";
import { getPack } from "./providerPacks";
import { normalizeHttpsUrl } from "./url";

/**
 * Owner dispatch + derived order status + buyer tracking (FR-14/15/16, NFR-5/19).
 *
 * The Owner sets only the SHIPMENT status; the Order status is DERIVED from it (FR-16).
 * Illegal shipment transitions are rejected (strict FSM). Each update appends a timeline
 * event, advances the buyer's tracker, and enqueues a notification.
 */

const SHIPMENT_STATES = [
  "pending",
  "dispatched",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "failed",
  "returned",
] as const;
type ShipmentStatus = (typeof SHIPMENT_STATES)[number];

const ALLOWED: Record<ShipmentStatus, ShipmentStatus[]> = {
  pending: ["dispatched", "failed"],
  dispatched: ["in_transit", "out_for_delivery", "delivered", "failed"],
  in_transit: ["out_for_delivery", "delivered", "failed"],
  out_for_delivery: ["delivered", "failed", "returned"],
  delivered: [],
  failed: ["returned"],
  returned: [],
};

/** Order status derived from shipment status (FR-16) — never set directly by the owner. */
function deriveOrderStatus(shipment: ShipmentStatus): "paid" | "shipped" | "completed" {
  if (shipment === "delivered") return "completed";
  if (shipment === "dispatched" || shipment === "in_transit" || shipment === "out_for_delivery") return "shipped";
  return "paid";
}

/** Fulfillment queue: paid physical orders not yet delivered, oldest first (FR-15). */
export const queue = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_shop_status", (q) => q.eq("shopId", shopId).eq("status", "paid"))
      .take(200);
    const shipped = await ctx.db
      .query("orders")
      .withIndex("by_shop_status", (q) => q.eq("shopId", shopId).eq("status", "shipped"))
      .take(200);

    const open = [...orders, ...shipped].sort((a, b) => a._creationTime - b._creationTime);
    return open.map((o) => ({
      _id: o._id,
      orderNumber: o.orderNumber ?? null,
      status: o.status,
      createdAt: o._creationTime,
    }));
  },
});

/** Owner order detail (order + shipment + address). */
export const ownerOrder = query({
  args: { token: v.string(), orderId: v.id("orders") },
  handler: async (ctx, { token, orderId }) => {
    const shopId = await requireOwner(ctx, token);
    const order = await ctx.db.get(orderId);
    if (!order || order.shopId !== shopId) return null;
    const shipment = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .first();
    const lines = await Promise.all(
      order.lines.map(async (l) => {
        const product = await ctx.db.get(l.productId);
        return {
          name: product?.name ?? "Item",
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          currency: l.currency,
          thumb: product?.coverImage ? await ctx.storage.getUrl(product.coverImage) : null,
        };
      }),
    );
    return {
      _id: order._id,
      orderNumber: order.orderNumber ?? null,
      status: order.status,
      total: order.total,
      currency: order.currency,
      address: order.shippingAddress ?? null,
      lines,
      shipment: shipment
        ? {
            status: shipment.status,
            trackingUrl: shipment.trackingUrl ?? null,
            carrier: shipment.carrier ?? null,
            events: shipment.events,
          }
        : null,
    };
  },
});

export const attachTracking = mutation({
  args: {
    token: v.string(),
    orderId: v.id("orders"),
    trackingUrl: v.optional(v.string()),
    carrier: v.optional(v.string()),
    trackingNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const order = await ctx.db.get(args.orderId);
    if (!order || order.shopId !== shopId) throw new Error("Order not found.");
    const shipment = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .first();
    if (!shipment) throw new Error("No shipment for this order.");

    // A pasted link wins; otherwise build from the active Provider Pack's carrier preset.
    const shop = await ctx.db.get(shopId);
    const presets = getPack(shop?.providerPack ?? "generic").courierPresets;
    let trackingUrl = normalizeHttpsUrl(args.trackingUrl, "Tracking URL");
    const carrier = args.carrier?.trim().toLowerCase() || undefined;
    if (!trackingUrl && carrier && args.trackingNumber && presets[carrier]) {
      trackingUrl = presets[carrier] + encodeURIComponent(args.trackingNumber.trim());
    }
    await ctx.db.patch(shipment._id, { trackingUrl, carrier });
    await audit(ctx, shopId, "shipment.tracking", `shipment:${shipment._id}`);
  },
});

export const advanceShipment = mutation({
  args: {
    token: v.string(),
    orderId: v.id("orders"),
    status: v.union(...SHIPMENT_STATES.map((s) => v.literal(s))),
    podPhoto: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const order = await ctx.db.get(args.orderId);
    if (!order || order.shopId !== shopId) throw new Error("Order not found.");
    const shipment = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .first();
    if (!shipment) throw new Error("No shipment for this order.");

    const current = shipment.status as ShipmentStatus;
    if (!ALLOWED[current].includes(args.status)) {
      throw new Error(`Can't move a ${current} shipment to ${args.status}.`);
    }

    const events = [...shipment.events, { status: args.status, at: Date.now() }];
    await ctx.db.patch(shipment._id, {
      status: args.status,
      events,
      ...(args.podPhoto !== undefined ? { podPhoto: normalizeHttpsUrl(args.podPhoto, "Proof-of-delivery photo URL") } : {}),
    });

    // Derive the order status from the shipment (FR-16) — don't touch cancelled/refunded.
    if (order.status === "paid" || order.status === "shipped" || order.status === "processing") {
      await ctx.db.patch(args.orderId, { status: deriveOrderStatus(args.status) });
    }

    await audit(ctx, shopId, `shipment.${args.status}`, `shipment:${shipment._id}`);

    // Notify the buyer (FR-19).
    const user = await ctx.db.get(order.userId);
    if (user) {
      await ctx.db.insert("notifications", {
        shopId,
        userId: order.userId,
        telegramId: user.telegramId,
        body: `Order #${order.orderNumber ?? ""}: ${args.status.replace(/_/g, " ")}.`,
        status: "queued",
        attempts: 0,
        nextAttemptAt: Date.now(),
      });
    }
  },
});
