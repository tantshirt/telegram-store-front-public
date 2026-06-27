/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

describe("orders.get — buyer authorization", () => {
  test("returns order detail only for the buyer session that owns the order", async () => {
    const t = convexTest(schema, modules);
    const seed = await t.run(async (ctx) => {
      const shopId = await ctx.db.insert("shops", { name: "S", currency: "XTR", providerPack: "generic" });
      const owner = await ctx.db.insert("users", { telegramId: "1", username: "owner" });
      const other = await ctx.db.insert("users", { telegramId: "2", username: "other" });
      await ctx.db.insert("sessions", { userId: owner, token: "owner-token", expiresAt: Date.now() + 60_000 });
      await ctx.db.insert("sessions", { userId: other, token: "other-token", expiresAt: Date.now() + 60_000 });
      const productId = await ctx.db.insert("products", {
        shopId,
        name: "File",
        description: "d",
        type: "digital",
        price: 10,
        currency: "XTR",
        galleryImages: [],
        digitalAsset: "https://example.com/file",
        isActive: true,
      });
      const orderId = await ctx.db.insert("orders", {
        shopId,
        userId: owner,
        status: "paid",
        lines: [{ productId, type: "digital" as const, unitPrice: 10, currency: "XTR", quantity: 1 }],
        total: 10,
        currency: "XTR",
      });
      await ctx.db.insert("grants", { orderId, userId: owner, assetRef: "https://example.com/file", status: "active" });
      return { orderId };
    });

    const own = await t.query(api.orders.get, { token: "owner-token", orderId: seed.orderId });
    expect(own?.grant?.assetRef).toBe("https://example.com/file");

    const crossUser = await t.query(api.orders.get, { token: "other-token", orderId: seed.orderId });
    expect(crossUser).toBeNull();
  });
});
