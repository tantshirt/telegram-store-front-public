import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";

/**
 * Hello-Store seed (FR-21). Makes a fresh clone demonstrably end-to-end and
 * good-looking: one Shop + a mix of digital (Stars, unlimited) and physical
 * (card, real inventory) products — including low-stock and sold-out states so
 * the live-inventory UI is visible the moment you open the store. The order
 * counter is primed so the first real order is #1001.
 *
 * Imagery is uploaded into Convex File Storage (the same path owners use), so the
 * demo also proves the storage pipeline. `ctx.storage.store` is action-only, so
 * `helloStore` is an action that fetches + stores blobs, then hands the resulting
 * _storage ids to the `insertSeed` mutation.
 *
 * Run: `bun run seed:hello-store`  (→ convex run seed:helloStore)
 * Idempotent: re-running when a shop already exists is a no-op.
 */

// Deterministic-by-seed placeholder imagery. Same seed → same picture.
const img = (seed: string) => `https://picsum.photos/seed/${seed}/1000/1000`;

type SeedProduct = {
  name: string;
  description: string;
  type: "digital" | "physical";
  price: number;
  currency: string;
  inventory: number;
  coverSeed: string;
  gallerySeeds: string[];
};

const SEED_PRODUCTS: SeedProduct[] = [
  // Digital — Stars, not stock-limited (shows no scarcity UI).
  {
    name: "Starter Template",
    description:
      "A clean Next.js + Convex starter you can clone in minutes. Production-ready auth, payments, and a design system included.",
    type: "digital",
    price: 50,
    currency: "XTR",
    inventory: 999_999,
    coverSeed: "starter",
    gallerySeeds: ["starter-2", "starter-3"],
  },
  {
    name: "Icon Pack",
    description: "120 crisp UI icons — SVG + PNG, pixel-aligned at every size.",
    type: "digital",
    price: 30,
    currency: "XTR",
    inventory: 999_999,
    coverSeed: "icons",
    gallerySeeds: ["icons-2"],
  },
  // Physical — card, real inventory. A healthy stock, a low-stock, and a sold-out
  // so every live-stock state is on the shelf from the first launch.
  {
    name: "Aurora Tee",
    description: "Heavyweight organic cotton, screen-printed mark. Runs true to size.",
    type: "physical",
    price: 3.8,
    currency: "TON",
    inventory: 42,
    coverSeed: "tee",
    gallerySeeds: ["tee-2", "tee-3"],
  },
  {
    name: "Founders Hoodie",
    description:
      "Limited first run — brushed fleece, embroidered logo. Once it's gone, it's gone.",
    type: "physical",
    price: 8.4,
    currency: "TON",
    inventory: 2,
    coverSeed: "hoodie",
    gallerySeeds: ["hoodie-2"],
  },
  {
    name: "Enamel Pin",
    description: "Hard-enamel collector's pin with a rubber clutch back.",
    type: "physical",
    price: 1.2,
    currency: "TON",
    inventory: 0,
    coverSeed: "pin",
    gallerySeeds: [],
  },
];

export const helloStore = action({
  args: {},
  handler: async (ctx): Promise<{ shopId: Id<"shops">; seeded: boolean; products?: number }> => {
    const existing = await ctx.runQuery(internal.seed.existingShop, {});
    if (existing) return { shopId: existing, seeded: false };

    // Best-effort blob upload: a flaky image fetch degrades to "no image", never a failed seed.
    async function store(seed: string): Promise<Id<"_storage"> | null> {
      try {
        const res = await fetch(img(seed));
        if (!res.ok) return null;
        return await ctx.storage.store(await res.blob());
      } catch {
        return null;
      }
    }

    const products = await Promise.all(
      SEED_PRODUCTS.map(async (p) => {
        const coverImage = await store(p.coverSeed);
        const galleryImages = (
          await Promise.all(p.gallerySeeds.map((s) => store(s)))
        ).filter((id): id is Id<"_storage"> => id !== null);
        return {
          name: p.name,
          description: p.description,
          type: p.type,
          price: p.price,
          currency: p.currency,
          inventory: p.inventory,
          coverImage: coverImage ?? undefined,
          galleryImages,
        };
      }),
    );

    const result = await ctx.runMutation(internal.seed.insertSeed, { products });
    return result;
  },
});

export const existingShop = internalQuery({
  args: {},
  handler: async (ctx): Promise<Id<"shops"> | null> => {
    const shop = await ctx.db.query("shops").first();
    return shop?._id ?? null;
  },
});

export const insertSeed = internalMutation({
  args: {
    products: v.array(
      v.object({
        name: v.string(),
        description: v.string(),
        type: v.union(v.literal("digital"), v.literal("physical")),
        price: v.number(),
        currency: v.string(),
        inventory: v.number(),
        coverImage: v.optional(v.id("_storage")),
        galleryImages: v.array(v.id("_storage")),
      }),
    ),
  },
  handler: async (ctx, { products }) => {
    // Re-check inside the transaction so concurrent seeds can't double-insert.
    const existing = await ctx.db.query("shops").first();
    if (existing) return { shopId: existing._id, seeded: false as const };

    const shopId = await ctx.db.insert("shops", {
      name: "Aurora Goods",
      currency: "TON", // physical rail settles on-chain in TON; digital goods use Stars
      providerPack: "ton",
      // tonWallet is set by the owner in Settings — the watcher no-ops until then.
    });

    // Order numbers start at #1001 (FR-11: gapless per-Shop counter; seeded at 1000).
    await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });

    for (const p of products) {
      const productId = await ctx.db.insert("products", {
        shopId,
        name: p.name,
        description: p.description,
        type: p.type,
        price: p.price,
        currency: p.currency,
        coverImage: p.coverImage,
        galleryImages: p.galleryImages,
        isActive: true,
      });
      await ctx.db.insert("variants", {
        productId,
        name: "Standard",
        priceDelta: 0,
        inventory: p.inventory,
      });
    }

    return { shopId, seeded: true as const, products: products.length };
  },
});
