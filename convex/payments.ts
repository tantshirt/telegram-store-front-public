import { action, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { validateInitData } from "./initData";
import { signPayload } from "./payload";
import * as telegram from "./telegram";

/**
 * Stars checkout & exactly-once fulfillment (FR-8, FR-10, FR-11, FR-13, FR-19; NFR-1/10/11).
 *
 * Flow:
 *   client → action createStarsInvoice (validates initData, creates pending order, returns invoice link)
 *   buyer pays in Telegram's native sheet
 *   Telegram → POST /telegram/webhook → verifyPayload → internalMutation fulfillStars
 *
 * The correctness core is `fulfillStars`: a single transactional mutation that is
 * idempotent per charge, guards against a second distinct charge per order, verifies
 * the amount/currency against the order snapshot, assigns a gapless order number,
 * grants digital access, and enqueues the confirmation — all atomically.
 */

const INITDATA_MAX_AGE_S = 24 * 60 * 60;
const MAX_QUANTITY = 99;

/** A4 — create a pending order + Stars invoice link. Public (called from the Mini App). */
export const createStarsInvoice = action({
  args: {
    initDataRaw: v.string(),
    productId: v.id("products"),
    variantId: v.optional(v.id("variants")),
    quantity: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ invoiceLink: string; orderId: Id<"orders"> }> => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) throw new Error("Server is not configured (TELEGRAM_BOT_TOKEN).");

    // Authenticate the buyer (FR-1) — re-validate initData at checkout.
    const validated = await validateInitData(args.initDataRaw, botToken, INITDATA_MAX_AGE_S, Date.now());
    if (!validated.user?.id) throw new Error("Please reopen the app from Telegram and try again.");

    const nonce = crypto.randomUUID().replace(/-/g, "").slice(0, 8);

    const order = await ctx.runMutation(internal.payments.createPendingOrder, {
      telegramId: String(validated.user.id),
      username: validated.user.username,
      firstName: validated.user.first_name,
      productId: args.productId,
      variantId: args.variantId,
      quantity: args.quantity ?? 1,
      nonce,
    });

    const payload = await signPayload(order.orderId, nonce, botToken);
    const invoiceLink = await telegram.createStarsInvoiceLink({
      title: order.title,
      description: order.description,
      payload,
      amount: order.total,
    });

    return { invoiceLink, orderId: order.orderId };
  },
});

/** Create the pending order with a price snapshot (digital → Stars only). Internal. */
export const createPendingOrder = internalMutation({
  args: {
    telegramId: v.string(),
    username: v.optional(v.string()),
    firstName: v.optional(v.string()),
    productId: v.id("products"),
    variantId: v.optional(v.id("variants")),
    quantity: v.number(),
    nonce: v.string(),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product || !product.isActive) throw new Error("Product not available.");
    if (product.type !== "digital") {
      // Single-rail: Stars is digital-only (FR-6). Physical goes through Card checkout.
      throw new Error("This item isn't payable with Stars.");
    }
    if (!product.digitalAsset?.trim()) {
      throw new Error("This digital product is not ready for sale yet.");
    }

    let unitPrice = product.price;
    if (args.variantId) {
      const variant = await ctx.db.get(args.variantId);
      if (!variant || variant.productId !== args.productId) throw new Error("Invalid variant.");
      unitPrice += variant.priceDelta;
    }
    const quantity = assertQuantity(args.quantity);
    const total = unitPrice * quantity;

    // Upsert the buyer.
    const existing = await ctx.db
      .query("users")
      .withIndex("by_telegram_id", (q) => q.eq("telegramId", args.telegramId))
      .unique();
    const userId = existing
      ? existing._id
      : await ctx.db.insert("users", {
          telegramId: args.telegramId,
          username: args.username,
          firstName: args.firstName,
        });

    const orderId = await ctx.db.insert("orders", {
      shopId: product.shopId,
      userId,
      status: "pending_payment",
      lines: [
        {
          productId: args.productId,
          variantId: args.variantId,
          type: "digital",
          unitPrice,
          currency: product.currency,
          quantity,
        },
      ],
      total,
      currency: product.currency,
      paymentNonce: args.nonce,
    });

    return {
      orderId,
      title: product.name,
      description: product.description.slice(0, 255),
      total,
    };
  },
});

/**
 * A6 — exactly-once Stars fulfillment. Called from the webhook AFTER payload + secret-token
 * verification. `orderId` is the verified payload subject. One transactional mutation.
 */
export const fulfillStars = internalMutation({
  args: {
    orderId: v.id("orders"),
    nonce: v.string(),
    chargeId: v.string(),
    amount: v.number(),
    currency: v.string(),
  },
  handler: async (ctx, args) => {
    const idempotencyKey = `stars:${args.chargeId}`;

    // (1) Idempotency: a duplicate webhook for an already-processed charge is a no-op (FR-10).
    const seen = await ctx.db
      .query("payments")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (seen) return { status: "duplicate_noop" as const };

    const order = await ctx.db.get(args.orderId);
    if (!order) return { status: "no_order" as const };

    // (2) Order-level paid guard: a second DISTINCT charge on a non-pending order is
    //     recorded and auto-refunded — dedup is per-order, not only per-charge (FR-10).
    if (order.status !== "pending_payment" || order.paymentNonce !== args.nonce) {
      await ctx.db.insert("payments", {
        orderId: args.orderId,
        rail: "stars",
        idempotencyKey,
        amount: args.amount,
        currency: args.currency,
        status: "succeeded",
      });
      await ctx.scheduler.runAfter(0, internal.payments.autoRefundCharge, {
        userId: order.userId,
        chargeId: args.chargeId,
      });
      return { status: "auto_refunded_duplicate" as const };
    }

    // (3) Amount/currency must match the order snapshot, else refund (NFR-1).
    if (args.amount !== order.total || args.currency !== order.currency) {
      await ctx.db.insert("payments", {
        orderId: args.orderId,
        rail: "stars",
        idempotencyKey,
        amount: args.amount,
        currency: args.currency,
        status: "succeeded",
      });
      await ctx.scheduler.runAfter(0, internal.payments.autoRefundCharge, {
        userId: order.userId,
        chargeId: args.chargeId,
      });
      return { status: "auto_refunded_mismatch" as const };
    }

    const isDigital = order.lines.every((l) => l.type === "digital");
    const product = isDigital && order.lines[0] ? await ctx.db.get(order.lines[0].productId) : null;
    if (isDigital && !product?.digitalAsset?.trim()) {
      await ctx.db.insert("payments", {
        orderId: args.orderId,
        rail: "stars",
        idempotencyKey,
        amount: args.amount,
        currency: args.currency,
        status: "succeeded",
      });
      await ctx.db.patch(args.orderId, { status: "cancelled" });
      await ctx.scheduler.runAfter(0, internal.payments.autoRefundCharge, {
        userId: order.userId,
        chargeId: args.chargeId,
      });
      const user = await ctx.db.get(order.userId);
      if (user) {
        await ctx.db.insert("notifications", {
          shopId: order.shopId,
          userId: order.userId,
          telegramId: user.telegramId,
          body: "This digital product is temporarily unavailable. Your payment is being refunded.",
          status: "queued",
          attempts: 0,
          nextAttemptAt: Date.now(),
        });
      }
      return { status: "auto_refunded_missing_asset" as const };
    }

    // (4) Gapless per-Shop order number (FR-11).
    const counter = await ctx.db
      .query("counters")
      .withIndex("by_shop_name", (q) => q.eq("shopId", order.shopId).eq("name", "order_number"))
      .unique();
    const orderNumber = (counter?.value ?? 1000) + 1;
    if (counter) await ctx.db.patch(counter._id, { value: orderNumber });
    else await ctx.db.insert("counters", { shopId: order.shopId, name: "order_number", value: orderNumber });

    // (5) Payment + paid-state + grant + notification — atomic (FR-10/FR-11/FR-13/FR-19).
    await ctx.db.insert("payments", {
      orderId: args.orderId,
      rail: "stars",
      idempotencyKey,
      amount: args.amount,
      currency: args.currency,
      status: "succeeded",
    });
    await ctx.db.patch(args.orderId, { status: "paid", orderNumber });

    if (isDigital) {
      await ctx.db.insert("grants", {
        orderId: args.orderId,
        userId: order.userId,
        assetRef: product!.digitalAsset!, // checked above; the product's digital payload (FR-13)
        status: "active",
      });
    }

    const user = await ctx.db.get(order.userId);
    if (user) {
      await ctx.db.insert("notifications", {
        shopId: order.shopId,
        userId: order.userId,
        telegramId: user.telegramId,
        body: `Order #${orderNumber} confirmed. Thanks! Reply /paysupport for help.`,
        status: "queued",
        attempts: 0,
        nextAttemptAt: Date.now(),
      });
    }

    return { status: "paid" as const, orderNumber };
  },
});

/** Mark/answer pre_checkout: confirm the order is still pending and the amount matches (FR-8). */
export const checkPreCheckout = internalQuery({
  args: { orderId: v.id("orders"), nonce: v.string(), amount: v.number(), currency: v.string() },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return { ok: false, reason: "Order not found." };
    if (order.status !== "pending_payment" || order.paymentNonce !== args.nonce) {
      return { ok: false, reason: "This order is no longer awaiting payment." };
    }
    if (order.total !== args.amount || order.currency !== args.currency) {
      return { ok: false, reason: "Price changed — please reopen the product." };
    }
    return { ok: true as const, reason: "" };
  },
});

/** Auto-refund a duplicate/mismatched Stars charge, then record it (NFR-11). Internal action. */
export const autoRefundCharge = internalAction({
  args: { userId: v.id("users"), chargeId: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const user = await ctx.runQuery(internal.payments.getUserTelegramId, { userId: args.userId });
    if (!user) return;
    await telegram.refundStarPayment(user.telegramId, args.chargeId);
    await ctx.runMutation(internal.payments.markPaymentRefunded, { chargeId: args.chargeId });
  },
});

export const getUserTelegramId = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const u = await ctx.db.get(args.userId);
    return u ? { telegramId: u.telegramId } : null;
  },
});

/** Recent orders for a Telegram user — backs the mandatory /paysupport handler (FR-8). */
export const recentOrdersByTelegram = internalQuery({
  args: { telegramId: v.string() },
  handler: async (ctx, { telegramId }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_telegram_id", (q) => q.eq("telegramId", telegramId))
      .unique();
    if (!user) return [];
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(5);
    return orders
      .map((o) => ({ orderNumber: o.orderNumber ?? null, status: o.status }));
  },
});

function assertQuantity(quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new Error(`Quantity must be a whole number from 1 to ${MAX_QUANTITY}.`);
  }
  return quantity;
}

export const markPaymentRefunded = internalMutation({
  args: { chargeId: v.string() },
  handler: async (ctx, args) => {
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", `stars:${args.chargeId}`))
      .unique();
    if (payment && payment.status !== "refunded") {
      await ctx.db.patch(payment._id, { status: "refunded" });
    }
  },
});
