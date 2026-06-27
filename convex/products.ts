import { query } from "./_generated/server";
import { v } from "convex/values";
import { getPack } from "./providerPacks";
import { addressValidator, normalizeCartItems } from "./physical";

/**
 * Catalog reads (FR-2 browse, FR-3 detail+variants, FR-4 search).
 *
 * Single-Shop per deployment (v1): queries resolve "the" shop internally so the
 * client never needs a shopId. All reactive via Convex `useQuery` (NFR-6, no polling).
 */

/**
 * Pricing quote for the cart/checkout (FR-22). Runs the active Provider Pack's
 * delivery + tax rules — the SAME functions createPhysicalOrder uses — so the
 * preview matches the amount the buyer is charged on-chain. Delivery is flat per
 * pack today, so it's known before an address is entered; tax derives from the subtotal.
 */
export const quote = query({
  args: { subtotal: v.number(), address: v.optional(addressValidator) },
  handler: async (ctx, { subtotal, address }) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) return null;
    const pack = getPack(shop.providerPack);
    const deliveryFee = pack.deliveryFee((address ?? {}) as Record<string, unknown>);
    const tax = pack.taxLine(subtotal);
    return {
      currency: pack.currency,
      subtotal,
      deliveryFee,
      tax, // { label, amount } | null
      total: subtotal + deliveryFee + (tax?.amount ?? 0),
    };
  },
});

const quoteItem = v.object({
  productId: v.id("products"),
  variantId: v.id("variants"),
  quantity: v.number(),
});

export const quoteCart = query({
  args: { items: v.array(quoteItem), address: v.optional(addressValidator) },
  handler: async (ctx, { items, address }) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) return null;
    if (items.length === 0) {
      const pack = getPack(shop.providerPack);
      return { currency: pack.currency, subtotal: 0, deliveryFee: 0, tax: null, total: 0 };
    }
    const normalizedItems = normalizeCartItems(items);

    let subtotal = 0;
    let currency = shop.currency;
    for (const item of normalizedItems) {
      const quantity = assertQuantity(item.quantity);
      const product = await ctx.db.get(item.productId);
      if (!product || !product.isActive || product.shopId !== shop._id || product.type !== "physical") {
        throw new Error("A product in your cart is unavailable.");
      }
      const variant = await ctx.db.get(item.variantId);
      if (!variant || variant.productId !== product._id) throw new Error("Invalid variant.");
      currency = product.currency;
      subtotal += (product.price + variant.priceDelta) * quantity;
    }

    const pack = getPack(shop.providerPack);
    const deliveryFee = pack.deliveryFee((address ?? {}) as Record<string, unknown>);
    const tax = pack.taxLine(subtotal);
    return {
      currency,
      subtotal,
      deliveryFee,
      tax,
      total: subtotal + deliveryFee + (tax?.amount ?? 0),
    };
  },
});

/** Lightweight shop identity for the storefront hero/header (name + live catalog size). */
export const shopInfo = query({
  args: {},
  handler: async (ctx) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) return null;
    const active = await ctx.db
      .query("products")
      .withIndex("by_shop_active", (q) => q.eq("shopId", shop._id).eq("isActive", true))
      .take(500);
    return { name: shop.name, currency: shop.currency, productCount: active.length };
  },
});

/** Active products for the shop, optionally filtered by a case-insensitive substring (FR-2/FR-4). */
export const listActive = query({
  args: { search: v.optional(v.string()) },
  handler: async (ctx, { search }) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) return [];

    let products = await ctx.db
      .query("products")
      .withIndex("by_shop_active", (q) => q.eq("shopId", shop._id).eq("isActive", true))
      .take(100);

    const term = search?.trim().toLowerCase();
    if (term) {
      products = products.filter(
        (p) =>
          p.name.toLowerCase().includes(term) || p.description.toLowerCase().includes(term),
      );
    }

    return await Promise.all(
      products.map(async (p) => {
        // Live stock for physical goods: Σ(inventory − active holds) across variants.
        // Digital goods aren't stock-limited → stock = null (no scarcity UI).
        let stock: number | null = null;
        if (p.type === "physical") {
          const variants = await ctx.db
            .query("variants")
            .withIndex("by_product", (q) => q.eq("productId", p._id))
            .take(100);
          let total = 0;
          for (const variant of variants) {
            const active = await ctx.db
              .query("reservations")
              .withIndex("by_variant_status", (q) => q.eq("variantId", variant._id).eq("status", "active"))
              .take(1000);
            const held = active.reduce((sum, r) => sum + r.quantity, 0);
            total += Math.max(0, variant.inventory - held);
          }
          stock = total;
        }
        return {
          _id: p._id,
          name: p.name,
          price: p.price,
          currency: p.currency,
          type: p.type,
          image: p.coverImage ? await ctx.storage.getUrl(p.coverImage) : null,
          compareAtPrice: p.compareAtPrice ?? null,
          lowStockThreshold: p.lowStockThreshold ?? null,
          stock,
        };
      }),
    );
  },
});

/** A single active product with its variants and live availability (FR-3). */
export const getProduct = query({
  args: { productId: v.id("products") },
  handler: async (ctx, { productId }) => {
    const product = await ctx.db.get(productId);
    if (!product || !product.isActive) return null;

    const variants = await ctx.db
      .query("variants")
      .withIndex("by_product", (q) => q.eq("productId", productId))
      .take(100);

    // availability = inventory − Σ active reservations (FR-3 / FR-9)
    const withAvailability = await Promise.all(
      variants.map(async (variant) => {
        const active = await ctx.db
          .query("reservations")
          .withIndex("by_variant_status", (q) => q.eq("variantId", variant._id).eq("status", "active"))
          .take(1000);
        const held = active.reduce((sum, r) => sum + r.quantity, 0);
        return {
          _id: variant._id,
          name: variant.name,
          priceDelta: variant.priceDelta,
          availability: Math.max(0, variant.inventory - held),
        };
      }),
    );

    // Resolve storage ids → signed URLs: cover first, then the gallery (order preserved).
    const imageIds = [
      ...(product.coverImage ? [product.coverImage] : []),
      ...(product.galleryImages ?? []),
    ];
    const images = (
      await Promise.all(imageIds.map((id) => ctx.storage.getUrl(id)))
    ).filter((u): u is string => u !== null);

    return {
      _id: product._id,
      name: product.name,
      description: product.description,
      type: product.type,
      price: product.price,
      currency: product.currency,
      compareAtPrice: product.compareAtPrice ?? null,
      images,
      variants: withAvailability,
    };
  },
});

function assertQuantity(quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new Error("Quantity must be a whole number from 1 to 99.");
  }
  return quantity;
}
