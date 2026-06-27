import { internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getPack } from "./providerPacks";

/**
 * Physical commerce core: cart → reservation (anti-oversell) → pending order.
 * Payment is settled on-chain in TON (see convex/ton.ts) — the buyer sends the
 * exact amount + the order's memo to the shop wallet, and the watcher fulfills.
 *
 * Reservation-window decision (was parked): a hold is placed at order creation with
 * an expiry covering the payment window; on confirmed payment we RE-CHECK availability
 * and commit, and if stock is gone we FAIL SAFE rather than oversell (FR-9).
 */

export const RESERVATION_TTL_MS = 15 * 60 * 1000;
const MAX_QUANTITY = 99;
const MAX_LINE_ITEMS = 100;
const ADDRESS_FIELD_MAX = 200;

const lineItem = v.object({
  productId: v.id("products"),
  variantId: v.id("variants"),
  quantity: v.number(),
});

/**
 * Shipping-address shape (FR-22). A closed object of optional strings — NOT `v.any()` —
 * so a buyer can't persist arbitrary/unbounded nested blobs as an "address" (storage
 * abuse). Provider packs read `line1`/`postcode`; extra packs can read the rest.
 */
export const addressValidator = v.object({
  name: v.optional(v.string()),
  line1: v.optional(v.string()),
  line2: v.optional(v.string()),
  city: v.optional(v.string()),
  state: v.optional(v.string()),
  postcode: v.optional(v.string()),
  country: v.optional(v.string()),
  phone: v.optional(v.string()),
});

export type ShippingAddress = {
  name?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  phone?: string;
};

type CartLineItem = {
  productId: Id<"products">;
  variantId: Id<"variants">;
  quantity: number;
};

/** Trim + length-cap every address field before it's stored or validated (defense in depth). */
export function sanitizeAddress(address: Record<string, unknown>): ShippingAddress {
  const out: ShippingAddress = {};
  for (const key of ["name", "line1", "line2", "city", "state", "postcode", "country", "phone"] as const) {
    const val = address[key];
    if (typeof val !== "string") continue;
    const trimmed = val.trim();
    if (trimmed) out[key] = trimmed.slice(0, ADDRESS_FIELD_MAX);
  }
  return out;
}

/**
 * Public actions receive raw cart arrays. Normalize by variant server-side so a
 * caller cannot split the same variant across duplicate lines and bypass stock
 * checks or quantity caps.
 */
export function normalizeCartItems(items: CartLineItem[]): CartLineItem[] {
  if (items.length === 0) throw new Error("Your cart is empty.");
  if (items.length > MAX_LINE_ITEMS) throw new Error(`Cart can contain at most ${MAX_LINE_ITEMS} line items.`);

  const byVariant = new Map<string, CartLineItem>();
  for (const item of items) {
    const quantity = assertQuantity(item.quantity);
    const key = String(item.variantId);
    const existing = byVariant.get(key);
    if (!existing) {
      byVariant.set(key, { ...item, quantity });
      continue;
    }
    if (existing.productId !== item.productId) {
      throw new Error("Invalid cart: variant was submitted for multiple products.");
    }
    existing.quantity = assertQuantity(existing.quantity + quantity);
  }
  return [...byVariant.values()];
}

/** TON has 9 decimals; convert a decimal TON amount to an integer nanoton string. */
export function toNano(amountTon: number): string {
  return String(Math.round(amountTon * 1e9));
}

/**
 * Anti-oversell core (FR-9, NFR-2): check availability and reserve atomically, then
 * create the pending order with its TON payment binding (memo + exact nanoton amount +
 * expiry). Returns everything the checkout action needs to build the TON request.
 */
export const createPhysicalOrder = internalMutation({
  args: {
    telegramId: v.string(),
    username: v.optional(v.string()),
    firstName: v.optional(v.string()),
    items: v.array(lineItem),
    address: addressValidator,
    // TON binding (generated in the action so the mutation stays deterministic).
    paymentMemo: v.optional(v.string()),
    paymentExpiresAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) throw new Error("No shop configured.");
    const items = normalizeCartItems(args.items);
    const pack = getPack(shop.providerPack);
    const address = sanitizeAddress(args.address as Record<string, unknown>);
    const addressCheck = pack.validateAddress(address);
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
    for (const item of items) {
      const quantity = assertQuantity(item.quantity);
      const product = await ctx.db.get(item.productId);
      if (!product || !product.isActive) throw new Error("A product in your cart is unavailable.");
      if (product.type !== "physical") throw new Error("On-chain checkout is for physical goods only.");
      const variant = await ctx.db.get(item.variantId);
      if (!variant || variant.productId !== item.productId) throw new Error("Invalid variant.");

      const available = variant.inventory - (await activeHold(ctx, variant._id));
      if (available < quantity) throw new Error(`Only ${Math.max(0, available)} left of ${product.name}.`);

      const unitPrice = product.price + variant.priceDelta;
      subtotal += unitPrice * quantity;
      lines.push({
        productId: item.productId,
        variantId: item.variantId,
        type: "physical" as const,
        unitPrice,
        currency: product.currency,
        quantity,
      });
    }

    const currency = lines[0].currency;
    const deliveryFee = pack.deliveryFee(address);
    const tax = pack.taxLine(subtotal);
    const total = subtotal + deliveryFee + (tax?.amount ?? 0);
    const tonAmountNano = args.paymentMemo ? toNano(total) : undefined;

    const orderId = await ctx.db.insert("orders", {
      shopId: shop._id,
      userId,
      status: "pending_payment",
      lines,
      total,
      currency,
      shippingAddress: address,
      paymentMemo: args.paymentMemo,
      tonAmountNano,
      paymentExpiresAt: args.paymentExpiresAt,
    });

    // Place a hold per line covering the payment window.
    const expiresAt = args.paymentExpiresAt ?? Date.now() + RESERVATION_TTL_MS;
    for (const item of items) {
      const quantity = assertQuantity(item.quantity);
      await ctx.db.insert("reservations", {
        variantId: item.variantId,
        orderId,
        quantity,
        status: "active",
        expiresAt,
      });
    }

    return { orderId, total, currency, tonAmountNano, lineCount: lines.length };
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

// --- helpers (shared with convex/ton.ts) ------------------------------------

/** Sum of active holds for a variant. */
export async function activeHold(ctx: { db: any }, variantId: Id<"variants">): Promise<number> {
  const holds = await ctx.db
    .query("reservations")
    .withIndex("by_variant_status", (q: any) => q.eq("variantId", variantId).eq("status", "active"))
    .take(1000);
  return holds.reduce((sum: number, r: { quantity: number }) => sum + r.quantity, 0);
}

function assertQuantity(quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new Error(`Quantity must be a whole number from 1 to ${MAX_QUANTITY}.`);
  }
  return quantity;
}
