import { mutation } from "./_generated/server";

/**
 * Hello-Store seed (FR-21). Makes a fresh clone demonstrably end-to-end and
 * good-looking: one Shop + a mix of digital (Stars, unlimited) and physical
 * (card, real inventory) products — including low-stock and sold-out states so
 * the live-inventory UI is visible the moment you open the store. The order
 * counter is primed so the first real order is #1001.
 *
 * Run: `bun run seed:hello-store`  (→ convex run seed:helloStore)
 * Idempotent: re-running when a shop already exists is a no-op.
 */
const img = (seed: string) => `https://picsum.photos/seed/${seed}/800/800`;

export const helloStore = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("shops").first();
    if (existing) return { shopId: existing._id, seeded: false };

    const shopId = await ctx.db.insert("shops", {
      name: "Aurora Goods",
      currency: "XTR", // Telegram Stars for the digital demo goods
      providerPack: "generic",
    });

    // Order numbers start at #1001 (FR-11: gapless per-Shop counter; seeded at 1000).
    await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });

    async function product(
      p: {
        name: string;
        description: string;
        type: "digital" | "physical";
        price: number;
        currency: string;
        image: string;
        inventory: number;
      },
    ) {
      const productId = await ctx.db.insert("products", {
        shopId,
        name: p.name,
        description: p.description,
        type: p.type,
        price: p.price,
        currency: p.currency,
        images: [p.image],
        isActive: true,
      });
      await ctx.db.insert("variants", {
        productId,
        name: "Standard",
        priceDelta: 0,
        inventory: p.inventory,
      });
      return productId;
    }

    // Digital — Stars, not stock-limited (shows no scarcity UI).
    await product({
      name: "Starter Template",
      description: "A clean Next.js + Convex starter you can clone in minutes. Production-ready auth, payments, and a design system included.",
      type: "digital",
      price: 50,
      currency: "XTR",
      image: img("starter"),
      inventory: 999_999,
    });
    await product({
      name: "Icon Pack",
      description: "120 crisp UI icons — SVG + PNG, pixel-aligned at every size.",
      type: "digital",
      price: 30,
      currency: "XTR",
      image: img("icons"),
      inventory: 999_999,
    });

    // Physical — card, real inventory. A healthy stock, a low-stock, and a sold-out
    // so every live-stock state is on the shelf from the first launch.
    await product({
      name: "Aurora Tee",
      description: "Heavyweight organic cotton, screen-printed mark. Runs true to size.",
      type: "physical",
      price: 38,
      currency: "USD",
      image: img("tee"),
      inventory: 42,
    });
    await product({
      name: "Founders Hoodie",
      description: "Limited first run — brushed fleece, embroidered logo. Once it's gone, it's gone.",
      type: "physical",
      price: 84,
      currency: "USD",
      image: img("hoodie"),
      inventory: 2,
    });
    await product({
      name: "Enamel Pin",
      description: "Hard-enamel collector's pin with a rubber clutch back.",
      type: "physical",
      price: 12,
      currency: "USD",
      image: img("pin"),
      inventory: 0,
    });

    return { shopId, seeded: true, products: 5 };
  },
});
