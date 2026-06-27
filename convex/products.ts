import { query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Catalog reads (FR-2 browse, FR-3 detail+variants, FR-4 search).
 *
 * Single-Shop per deployment (v1): queries resolve "the" shop internally so the
 * client never needs a shopId. All reactive via Convex `useQuery` (NFR-6, no polling).
 */

/** Lightweight shop identity for the storefront hero/header (name + live catalog size). */
export const shopInfo = query({
  args: {},
  handler: async (ctx) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) return null;
    const active = await ctx.db
      .query("products")
      .withIndex("by_shop_active", (q) => q.eq("shopId", shop._id).eq("isActive", true))
      .collect();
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
      .collect();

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
            .collect();
          let total = 0;
          for (const variant of variants) {
            const active = await ctx.db
              .query("reservations")
              .withIndex("by_variant", (q) => q.eq("variantId", variant._id))
              .filter((q) => q.eq(q.field("status"), "active"))
              .collect();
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
          image: p.images[0] ?? null,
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
      .collect();

    // availability = inventory − Σ active reservations (FR-3 / FR-9)
    const withAvailability = await Promise.all(
      variants.map(async (variant) => {
        const active = await ctx.db
          .query("reservations")
          .withIndex("by_variant", (q) => q.eq("variantId", variant._id))
          .filter((q) => q.eq(q.field("status"), "active"))
          .collect();
        const held = active.reduce((sum, r) => sum + r.quantity, 0);
        return {
          _id: variant._id,
          name: variant.name,
          priceDelta: variant.priceDelta,
          availability: Math.max(0, variant.inventory - held),
        };
      }),
    );

    return {
      _id: product._id,
      name: product.name,
      description: product.description,
      type: product.type,
      price: product.price,
      currency: product.currency,
      images: product.images,
      variants: withAvailability,
    };
  },
});
