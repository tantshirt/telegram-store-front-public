import { action, internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { validateInitData } from "./initData";
import { signPayload } from "./payload";
import { getPack } from "./providerPacks";
import * as stripe from "./stripe";

/**
 * Physical commerce: cart → reservation (anti-oversell) → Stripe Card checkout →
 * exactly-once fulfillment (FR-5/6/7/9/10, NFR-2/10/11).
 *
 * Reservation-window decision (was parked): a hold is placed at checkout with an
 * expiry that covers the open payment window; on payment we RE-CHECK availability
 * and commit, and if stock is gone (hold expired + others took it) we FAIL SAFE with
 * an automatic refund rather than overselling (FR-9).
 */

const RESERVATION_TTL_MS = 15 * 60 * 1000;
const INITDATA_MAX_AGE_S = 24 * 60 * 60;

const lineItem = v.object({
  productId: v.id("products"),
  variantId: v.id("variants"),
  quantity: v.number(),
});

/** Create a pending physical order (with reservations) + a Stripe Checkout Session. Public. */
export const createPhysicalCheckout = action({
  args: {
    initDataRaw: v.string(),
    items: v.array(lineItem),
    address: v.any(),
    origin: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ checkoutUrl: string; orderId: Id<"orders"> }> => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!botToken) throw new Error("Server not configured (TELEGRAM_BOT_TOKEN).");
    if (!stripeKey) throw new Error("Card checkout isn't configured (STRIPE_SECRET_KEY).");
    if (args.items.length === 0) throw new Error("Your cart is empty.");

    const validated = await validateInitData(args.initDataRaw, botToken, INITDATA_MAX_AGE_S, Date.now());
    if (!validated.user?.id) throw new Error("Please reopen the app from Telegram and try again.");

    const nonce = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    const order = await ctx.runMutation(internal.physical.createPhysicalOrder, {
      telegramId: String(validated.user.id),
      username: validated.user.username,
      firstName: validated.user.first_name,
      items: args.items,
      address: args.address,
      nonce,
    });

    const payload = await signPayload(order.orderId, nonce, stripeKey);
    const session = await stripe.createCheckoutSession({
      amountCents: Math.round(order.total * 100),
      currency: order.currency,
      clientReference: payload,
      successUrl: `${args.origin}/order/${order.orderId}`,
      cancelUrl: `${args.origin}/cart`,
      description: `Order — ${order.lineCount} item(s)`,
    });

    return { checkoutUrl: session.url, orderId: order.orderId };
  },
});

/** Anti-oversell core: check availability and reserve, atomically (FR-9, NFR-2). */
export const createPhysicalOrder = internalMutation({
  args: {
    telegramId: v.string(),
    username: v.optional(v.string()),
    firstName: v.optional(v.string()),
    items: v.array(lineItem),
    address: v.any(),
    nonce: v.string(),
  },
  handler: async (ctx, args) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) throw new Error("No shop configured.");
    const pack = getPack(shop.providerPack);
    const addressCheck = pack.validateAddress(args.address as Record<string, unknown>);
    if (!addressCheck.ok) throw new Error(addressCheck.reason ?? "Invalid address.");

    const existing = await ctx.db
      .query("users")
      .withIndex("by_telegram_id", (q) => q.eq("telegramId", args.telegramId))
      .unique();
    const userId = existing
      ? existing._id
      : await ctx.db.insert("users", { telegramId: args.telegramId, username: args.username, firstName: args.firstName });

    const lines = [];
    let subtotal = 0;
    for (const item of args.items) {
      const product = await ctx.db.get(item.productId);
      if (!product || !product.isActive) throw new Error("A product in your cart is unavailable.");
      if (product.type !== "physical") throw new Error("Card checkout is for physical goods only.");
      const variant = await ctx.db.get(item.variantId);
      if (!variant || variant.productId !== item.productId) throw new Error("Invalid variant.");

      const available = variant.inventory - (await activeHold(ctx, variant._id));
      if (available < item.quantity) throw new Error(`Only ${Math.max(0, available)} left of ${product.name}.`);

      const unitPrice = product.price + variant.priceDelta;
      subtotal += unitPrice * item.quantity;
      lines.push({
        productId: item.productId,
        variantId: item.variantId,
        type: "physical" as const,
        unitPrice,
        currency: product.currency,
        quantity: item.quantity,
      });
    }

    const currency = lines[0].currency;
    const deliveryFee = pack.deliveryFee(args.address as Record<string, unknown>);
    const tax = pack.taxLine(subtotal);
    const total = subtotal + deliveryFee + (tax?.amount ?? 0);

    const orderId = await ctx.db.insert("orders", {
      shopId: shop._id,
      userId,
      status: "pending_payment",
      lines,
      total,
      currency,
      shippingAddress: args.address,
      paymentNonce: args.nonce,
    });

    // Place a hold per line covering the payment window.
    const expiresAt = Date.now() + RESERVATION_TTL_MS;
    for (const item of args.items) {
      await ctx.db.insert("reservations", {
        variantId: item.variantId,
        orderId,
        quantity: item.quantity,
        status: "active",
        expiresAt,
      });
    }

    return { orderId, total, currency, lineCount: lines.length };
  },
});

/** Exactly-once card fulfillment with reservation re-check + fail-safe refund. */
export const fulfillCard = internalMutation({
  args: {
    orderId: v.id("orders"),
    nonce: v.string(),
    paymentIntentId: v.string(),
    amount: v.number(), // minor units (cents)
    currency: v.string(),
  },
  handler: async (ctx, args) => {
    const idempotencyKey = `card:${args.paymentIntentId}`;

    const seen = await ctx.db
      .query("payments")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (seen) return { status: "duplicate_noop" as const };

    const order = await ctx.db.get(args.orderId);
    if (!order) return { status: "no_order" as const };

    // Order-level paid guard → record + auto-refund the extra charge.
    if (order.status !== "pending_payment" || order.paymentNonce !== args.nonce) {
      await recordPayment(ctx, args.orderId, idempotencyKey, args.amount, args.currency);
      await ctx.scheduler.runAfter(0, internal.physical.autoRefundCard, { paymentIntentId: args.paymentIntentId });
      return { status: "auto_refunded_duplicate" as const };
    }

    // Amount/currency must match the snapshot (cents vs total*100).
    const expectedCents = Math.round(order.total * 100);
    if (args.amount !== expectedCents || args.currency.toUpperCase() !== order.currency.toUpperCase()) {
      await recordPayment(ctx, args.orderId, idempotencyKey, args.amount, args.currency);
      await ctx.scheduler.runAfter(0, internal.physical.autoRefundCard, { paymentIntentId: args.paymentIntentId });
      return { status: "auto_refunded_mismatch" as const };
    }

    // Re-check every line is still satisfiable (FR-9 fail-safe).
    const reservations = await ctx.db
      .query("reservations")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .collect();

    for (const line of order.lines) {
      const variant = await ctx.db.get(line.variantId!);
      if (!variant) return failOversold();
      const ownHold = reservations.find(
        (r) => r.variantId === line.variantId && r.status === "active" && r.expiresAt > Date.now(),
      );
      if (ownHold) continue; // covered by our live hold → committable
      // hold expired/released → re-check live availability (excludes released holds)
      const available = variant.inventory - (await activeHold(ctx, variant._id));
      if (available < line.quantity) return failOversold();
    }

    // All satisfiable → commit: decrement inventory, mark holds committed.
    for (const line of order.lines) {
      const variant = await ctx.db.get(line.variantId!);
      if (variant) await ctx.db.patch(variant._id, { inventory: variant.inventory - line.quantity });
    }
    for (const r of reservations) {
      if (r.status === "active") await ctx.db.patch(r._id, { status: "committed" });
    }

    // Gapless order number, payment, paid state, shipment, notification — atomic.
    const counter = await ctx.db
      .query("counters")
      .withIndex("by_shop_name", (q) => q.eq("shopId", order.shopId).eq("name", "order_number"))
      .unique();
    const orderNumber = (counter?.value ?? 1000) + 1;
    if (counter) await ctx.db.patch(counter._id, { value: orderNumber });
    else await ctx.db.insert("counters", { shopId: order.shopId, name: "order_number", value: orderNumber });

    await recordPayment(ctx, args.orderId, idempotencyKey, args.amount, args.currency);
    await ctx.db.patch(args.orderId, { status: "paid", orderNumber });
    await ctx.db.insert("shipments", {
      orderId: args.orderId,
      status: "pending",
      events: [{ status: "paid", at: Date.now() }],
    });

    const user = await ctx.db.get(order.userId);
    if (user) {
      await ctx.db.insert("notifications", {
        userId: order.userId,
        telegramId: user.telegramId,
        body: `Order #${orderNumber} confirmed and being prepared. We'll notify you when it ships.`,
        status: "queued",
        attempts: 0,
        nextAttemptAt: Date.now(),
      });
    }

    return { status: "paid" as const, orderNumber };

    async function failOversold() {
      await recordPayment(ctx, args.orderId, idempotencyKey, args.amount, args.currency);
      await ctx.db.patch(args.orderId, { status: "cancelled" });
      await ctx.scheduler.runAfter(0, internal.physical.autoRefundCard, { paymentIntentId: args.paymentIntentId });
      return { status: "auto_refunded_oversold" as const };
    }
  },
});

/** Background sweep: release holds whose payment window has passed (FR-9). */
export const releaseExpiredReservations = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("reservations")
      .withIndex("by_status_expiry", (q) => q.eq("status", "active").lte("expiresAt", now))
      .take(100);
    for (const r of expired) await ctx.db.patch(r._id, { status: "released" });
    return { released: expired.length };
  },
});

export const autoRefundCard = internalAction({
  args: { paymentIntentId: v.string() },
  handler: async (ctx, args): Promise<void> => {
    await stripe.refundPaymentIntent(args.paymentIntentId);
    await ctx.runMutation(internal.physical.markCardRefunded, { paymentIntentId: args.paymentIntentId });
  },
});

export const markCardRefunded = internalMutation({
  args: { paymentIntentId: v.string() },
  handler: async (ctx, args) => {
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", `card:${args.paymentIntentId}`))
      .unique();
    if (payment && payment.status !== "refunded") await ctx.db.patch(payment._id, { status: "refunded" });
  },
});

// --- helpers ---------------------------------------------------------------

/** Sum of active holds for a variant. */
async function activeHold(ctx: { db: any }, variantId: Id<"variants">): Promise<number> {
  const holds = await ctx.db
    .query("reservations")
    .withIndex("by_variant", (q: any) => q.eq("variantId", variantId))
    .filter((q: any) => q.eq(q.field("status"), "active"))
    .collect();
  return holds.reduce((sum: number, r: { quantity: number }) => sum + r.quantity, 0);
}

async function recordPayment(
  ctx: { db: any },
  orderId: Id<"orders">,
  idempotencyKey: string,
  amount: number,
  currency: string,
): Promise<void> {
  await ctx.db.insert("payments", {
    orderId,
    rail: "card",
    idempotencyKey,
    amount,
    currency,
    status: "succeeded",
  });
}
