import { internalMutation } from "./_generated/server";

/**
 * One-shot migration: normalize legacy product docs to the cover/gallery image
 * model. Drops the old `images` string array and ensures `galleryImages` is set.
 * Idempotent and safe to re-run.
 *
 * Run: `bunx convex run migrations:backfillProductImages`
 */
export const backfillProductImages = internalMutation({
  args: {},
  handler: async (ctx) => {
    const products = await ctx.db.query("products").collect();
    let fixed = 0;
    for (const p of products) {
      const hasLegacy = (p as { images?: unknown }).images !== undefined;
      const missingGallery = p.galleryImages === undefined;
      if (hasLegacy || missingGallery) {
        // Patching a field to `undefined` removes it from the document.
        await ctx.db.patch(p._id, {
          images: undefined,
          galleryImages: p.galleryImages ?? [],
        } as Record<string, unknown>);
        fixed++;
      }
    }
    return { scanned: products.length, fixed };
  },
});
