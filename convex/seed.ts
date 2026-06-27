import { mutation } from "./_generated/server";

/**
 * Hello-Store seed (FR-21). Makes a fresh clone demonstrably end-to-end:
 * one Shop + two digital products, with the order counter primed so the first
 * real order is #1001 (a shop that "feels real", not a fresh install).
 *
 * Run: `bun run seed:hello-store`  (→ convex run seed:helloStore)
 * Idempotent: re-running when a shop already exists is a no-op.
 */
export const helloStore = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("shops").first();
    if (existing) return { shopId: existing._id, seeded: false };

    const shopId = await ctx.db.insert("shops", {
      name: "Hello Store",
      currency: "XTR", // Telegram Stars for the digital demo goods
      providerPack: "generic",
    });

    // Order numbers start at #1001 (FR-11: gapless per-Shop counter; seeded at 1000).
    await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });

    const template = await ctx.db.insert("products", {
      shopId,
      name: "Starter Template",
      description: "A clean Next.js + Convex starter you can clone in minutes.",
      type: "digital",
      price: 50,
      currency: "XTR",
      images: [],
      isActive: true,
    });
    await ctx.db.insert("variants", {
      productId: template,
      name: "Standard",
      priceDelta: 0,
      inventory: 999_999, // effectively unlimited for a digital good
    });

    const iconPack = await ctx.db.insert("products", {
      shopId,
      name: "Icon Pack",
      description: "120 crisp UI icons — SVG + PNG.",
      type: "digital",
      price: 30,
      currency: "XTR",
      images: [],
      isActive: true,
    });
    await ctx.db.insert("variants", {
      productId: iconPack,
      name: "Standard",
      priceDelta: 0,
      inventory: 999_999,
    });

    return { shopId, seeded: true, products: 2 };
  },
});
