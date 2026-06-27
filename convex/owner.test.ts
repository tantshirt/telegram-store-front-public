/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { verifyTOTP } from "./totp";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

/** Seed a shop + a valid owner session token. */
async function setupOwner(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", { name: "S", currency: "XTR", providerPack: "generic" });
    const token = "owner-token";
    await ctx.db.insert("ownerSessions", { shopId, token, expiresAt: Date.now() + 60_000 });
    return { shopId, token };
  });
}

describe("FR-18 / NFR-5 — owner catalog CRUD + audit", () => {
  test("createProduct inserts product + Standard variant and writes an audit entry", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);

    const { productId } = await t.mutation(api.owner.createProduct, {
      token,
      name: "New Thing",
      description: "desc",
      type: "digital",
      price: 25,
      currency: "XTR",
      inventory: 100,
    });

    const product = await t.run((ctx) => ctx.db.get(productId as Id<"products">));
    expect(product?.name).toBe("New Thing");
    expect(product?.isActive).toBe(false); // starts inactive

    const variants = await t.run((ctx) => ctx.db.query("variants").collect());
    expect(variants).toHaveLength(1);
    expect(variants[0].inventory).toBe(100);

    const audit = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(audit.some((a) => a.action === "product.create")).toBe(true);
  });

  test("setProductActive toggles isActive and audits", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);
    const { productId } = await t.mutation(api.owner.createProduct, {
      token,
      name: "X",
      description: "d",
      type: "digital",
      price: 1,
      currency: "XTR",
      inventory: 1,
      digitalAsset: "https://example.com/file",
    });

    await t.mutation(api.owner.setProductActive, {
      token, productId: productId as Id<"products">, isActive: true,
    });

    const product = await t.run((ctx) => ctx.db.get(productId as Id<"products">));
    expect(product?.isActive).toBe(true);
    const audit = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(audit.some((a) => a.action === "product.activate")).toBe(true);
  });

  test("digital products cannot be activated without a digital asset", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);
    const { productId } = await t.mutation(api.owner.createProduct, {
      token, name: "X", description: "d", type: "digital", price: 1, currency: "XTR", inventory: 1,
    });

    await expect(
      t.mutation(api.owner.setProductActive, {
        token,
        productId: productId as Id<"products">,
        isActive: true,
      }),
    ).rejects.toThrow("digital access");
  });

  test("digital asset URLs must be HTTPS", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);

    await expect(
      t.mutation(api.owner.createProduct, {
        token,
        name: "X",
        description: "d",
        type: "digital",
        price: 1,
        currency: "XTR",
        inventory: 1,
        digitalAsset: "javascript:alert(1)",
      }),
    ).rejects.toThrow("https");
  });

  test("owner functions reject an invalid/expired session token", async () => {
    const t = convexTest(schema, modules);
    await setupOwner(t);
    await expect(t.query(api.owner.listProducts, { token: "bogus" })).rejects.toThrow();
  });

  test("revokeOwnerSession invalidates the current owner token", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);

    await t.mutation(api.owner.revokeOwnerSession, { token });

    await expect(t.query(api.owner.listProducts, { token })).rejects.toThrow();
  });
});

describe("product imagery — Convex File Storage", () => {
  test("generateProductUploadUrl mints a URL for an owner and rejects bogus tokens", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);
    const url = await t.mutation(api.owner.generateProductUploadUrl, { token });
    expect(typeof url).toBe("string");
    expect(url.length).toBeGreaterThan(0);
    await expect(
      t.mutation(api.owner.generateProductUploadUrl, { token: "bogus" }),
    ).rejects.toThrow();
  });

  test("updateProduct deletes storage blobs dropped from cover/gallery", async () => {
    const t = convexTest(schema, modules);
    const { shopId, token } = await setupOwner(t);

    // Stand up a product with a cover + two gallery blobs in storage.
    const { productId, cover, keep, drop } = await t.run(async (ctx) => {
      const cover = await ctx.storage.store(new Blob(["cover"]));
      const keep = await ctx.storage.store(new Blob(["keep"]));
      const drop = await ctx.storage.store(new Blob(["drop"]));
      const productId = await ctx.db.insert("products", {
        shopId,
        name: "Tee",
        description: "d",
        type: "physical",
        price: 10,
        currency: "USD",
        coverImage: cover,
        galleryImages: [keep, drop],
        isActive: true,
      });
      return { productId, cover, keep, drop };
    });

    // Drop `drop` from the gallery; keep the cover and `keep`.
    await t.mutation(api.owner.updateProduct, {
      token,
      productId,
      coverImage: cover,
      galleryImages: [keep],
    });

    await t.run(async (ctx) => {
      expect(await ctx.db.system.get(drop)).toBeNull(); // orphan cleaned up
      expect(await ctx.db.system.get(cover)).not.toBeNull(); // still referenced
      expect(await ctx.db.system.get(keep)).not.toBeNull();
      const product = await ctx.db.get(productId);
      expect(product?.galleryImages).toEqual([keep]);
    });
  });
});

describe("NFR-8 — owner login rate limit", () => {
  test("blocks after the max attempts within the window", async () => {
    const t = convexTest(schema, modules);
    const args = { key: "owner_login", max: 3, windowMs: 60_000 } as const;
    // internal mutation reachable in tests via api surface is internal; call through t with internal
    const { internal } = await import("./_generated/api");
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await t.mutation(internal.owner.checkRateLimit, args);
      results.push(r.ok);
    }
    expect(results).toEqual([true, true, true, false]);
  });
});

describe("FR-18 — TOTP verification (RFC 6238 SHA-1 test vector)", () => {
  test("accepts the known code and rejects a wrong one", async () => {
    // RFC 6238 secret "12345678901234567890" → base32; at T=59s (step 1) the code is 287082.
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(await verifyTOTP(secret, "287082", 59_000, 0)).toBe(true);
    expect(await verifyTOTP(secret, "000000", 59_000, 0)).toBe(false);
  });
});
