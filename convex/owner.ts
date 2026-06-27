import { action, internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { verifyTOTP } from "./totp";
import { normalizeHttpsUrl } from "./url";

/**
 * Owner dashboard auth + audited catalog CRUD (FR-18, FR-2/FR-3, NFR-5, NFR-8).
 *
 * Auth (skeleton, §10.1 — replace with an IdP for production): passcode + TOTP verified
 * against the Convex env (OWNER_DASHBOARD_PASS_HASH = sha256(passcode) hex,
 * OWNER_TOTP_SECRET = base32). Login mints an opaque owner-session token (sessionStorage
 * on the client; passed as `token` to owner functions). Attempts are rate-limited (NFR-8).
 *
 * Every sensitive mutation writes an audit-log entry (NFR-5).
 */

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8h owner shift
const LOGIN_MAX = 5;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const login = action({
  args: { passcode: v.string(), totp: v.string() },
  handler: async (ctx, args): Promise<{ token: string; expiresAt: number }> => {
    const passHash = process.env.OWNER_DASHBOARD_PASS_HASH;
    const totpSecret = process.env.OWNER_TOTP_SECRET;
    if (!passHash || !totpSecret) {
      throw new Error("Owner auth isn't configured. Set OWNER_DASHBOARD_PASS_HASH and OWNER_TOTP_SECRET in the Convex env.");
    }

    // Throttle FIRST (NFR-8): every attempt is gated before we spend any crypto on
    // verification — this bounds brute force and removes a verify-timing oracle.
    const rl = await ctx.runMutation(internal.owner.checkRateLimit, {
      key: "owner_login",
      max: LOGIN_MAX,
      windowMs: LOGIN_WINDOW_MS,
    });
    if (!rl.ok) throw new Error("Too many attempts. Wait a few minutes and try again.");

    const passOk = await verifyPasscode(args.passcode, passHash);
    const totpOk = await verifyTOTP(totpSecret, args.totp, Date.now());
    if (!passOk || !totpOk) {
      throw new Error("That passcode or code didn't match. Try again.");
    }

    const token = crypto.randomUUID();
    const expiresAt = Date.now() + SESSION_TTL_MS;
    await ctx.runMutation(internal.owner.createOwnerSession, { token, expiresAt });
    return { token, expiresAt };
  },
});

export const checkRateLimit = internalMutation({
  args: { key: v.string(), max: v.number(), windowMs: v.number() },
  handler: async (ctx, { key, max, windowMs }) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("rateLimits")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (!existing || now - existing.windowStart > windowMs) {
      if (existing) await ctx.db.patch(existing._id, { count: 1, windowStart: now });
      else await ctx.db.insert("rateLimits", { key, count: 1, windowStart: now });
      return { ok: true };
    }
    if (existing.count >= max) return { ok: false };
    await ctx.db.patch(existing._id, { count: existing.count + 1 });
    return { ok: true };
  },
});

export const createOwnerSession = internalMutation({
  args: { token: v.string(), expiresAt: v.number() },
  handler: async (ctx, args) => {
    const shop = await ctx.db.query("shops").first();
    if (!shop) throw new Error("No shop exists yet — seed the Hello-Store first.");
    await ctx.db.insert("ownerSessions", {
      shopId: shop._id,
      token: args.token,
      expiresAt: args.expiresAt,
    });
  },
});

export const revokeOwnerSession = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await ctx.db
      .query("ownerSessions")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (session) await ctx.db.delete(session._id);
  },
});

/** Resolve + authorize an owner session token → the owner's shopId. Throws if invalid. */
export async function requireOwner(ctx: QueryCtx | MutationCtx, token: string): Promise<Id<"shops">> {
  const session = await ctx.db
    .query("ownerSessions")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (!session || session.expiresAt < Date.now()) {
    throw new Error("Your owner session expired. Please sign in again.");
  }
  return session.shopId;
}

export async function audit(ctx: MutationCtx, shopId: Id<"shops">, actionName: string, entity: string) {
  await ctx.db.insert("auditLog", { shopId, actor: "owner", action: actionName, entity, at: Date.now() });
}

// ---------------------------------------------------------------------------
// Catalog management
// ---------------------------------------------------------------------------

/**
 * Mint a one-shot upload URL for a product image (cover or gallery). The client
 * POSTs the file bytes to this URL and gets back a `{ storageId }` it then hands
 * to create/updateProduct. Owner-gated so only an authed owner can write blobs.
 */
export const generateProductUploadUrl = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireOwner(ctx, token);
    return await ctx.storage.generateUploadUrl();
  },
});

/**
 * Delete an uploaded blob that never got attached to a saved product (the editor
 * uploads eagerly, so a removed-before-save or cancelled image would otherwise
 * leak). Owner-gated. Persisted product images are cleaned by updateProduct's diff.
 */
export const deleteUpload = mutation({
  args: { token: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { token, storageId }) => {
    await requireOwner(ctx, token);
    await ctx.storage.delete(storageId);
  },
});

/** All products (active + inactive) with variants, for the owner catalog. */
export const listProducts = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const products = await ctx.db
      .query("products")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .take(500);
    return await Promise.all(
      products.map(async (p) => {
        const variants = await ctx.db
          .query("variants")
          .withIndex("by_product", (q) => q.eq("productId", p._id))
          .take(100);
        return {
          _id: p._id,
          name: p.name,
          description: p.description,
          type: p.type,
          price: p.price,
          currency: p.currency,
          isActive: p.isActive,
          sku: p.sku ?? null,
          compareAtPrice: p.compareAtPrice ?? null,
          lowStockThreshold: p.lowStockThreshold ?? null,
          // Raw _storage ids (so the editor can diff/remove) + resolved signed URLs (display).
          coverImage: p.coverImage ?? null,
          galleryImages: p.galleryImages ?? [],
          coverUrl: p.coverImage ? await ctx.storage.getUrl(p.coverImage) : null,
          galleryUrls: (
            await Promise.all((p.galleryImages ?? []).map((id) => ctx.storage.getUrl(id)))
          ).filter((u): u is string => u !== null),
          digitalAsset: p.digitalAsset ?? null,
          variants: variants.map((vt) => ({
            _id: vt._id,
            name: vt.name,
            priceDelta: vt.priceDelta,
            inventory: vt.inventory,
          })),
        };
      }),
    );
  },
});

export const createProduct = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    description: v.string(),
    type: v.union(v.literal("digital"), v.literal("physical")),
    price: v.number(),
    currency: v.string(),
    inventory: v.number(),
    coverImage: v.optional(v.id("_storage")),
    galleryImages: v.optional(v.array(v.id("_storage"))),
    sku: v.optional(v.string()),
    compareAtPrice: v.optional(v.number()),
    lowStockThreshold: v.optional(v.number()),
    digitalAsset: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const digitalAsset = normalizeHttpsUrl(args.digitalAsset, "Digital asset URL");
    const productId = await ctx.db.insert("products", {
      shopId,
      name: args.name,
      description: args.description,
      type: args.type,
      price: args.price,
      currency: args.currency,
      coverImage: args.coverImage,
      galleryImages: args.galleryImages ?? [],
      isActive: false, // start inactive; owner flips it on when ready
      sku: args.sku,
      compareAtPrice: args.compareAtPrice,
      lowStockThreshold: args.lowStockThreshold,
      digitalAsset,
    });
    await ctx.db.insert("variants", {
      productId,
      name: "Standard",
      priceDelta: 0,
      inventory: args.inventory,
    });
    await audit(ctx, shopId, "product.create", `product:${productId}`);
    return { productId };
  },
});

export const updateProduct = mutation({
  args: {
    token: v.string(),
    productId: v.id("products"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    price: v.optional(v.number()),
    sku: v.optional(v.string()),
    compareAtPrice: v.optional(v.union(v.number(), v.null())),
    lowStockThreshold: v.optional(v.union(v.number(), v.null())),
    digitalAsset: v.optional(v.string()),
    // When provided, these fully replace the product's imagery. Any _storage id that
    // drops out of the cover/gallery set is deleted from storage so blobs don't leak.
    coverImage: v.optional(v.union(v.id("_storage"), v.null())),
    galleryImages: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const product = await ctx.db.get(args.productId);
    if (!product || product.shopId !== shopId) throw new Error("Product not found.");

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name;
    if (args.description !== undefined) patch.description = args.description;
    if (args.price !== undefined) patch.price = args.price;
    if (args.sku !== undefined) patch.sku = args.sku;
    if (args.compareAtPrice !== undefined) patch.compareAtPrice = args.compareAtPrice ?? undefined;
    if (args.lowStockThreshold !== undefined) patch.lowStockThreshold = args.lowStockThreshold ?? undefined;
    if (args.digitalAsset !== undefined) {
      patch.digitalAsset = normalizeHttpsUrl(args.digitalAsset, "Digital asset URL");
    }

    // Image diff → cleanup. Compute the next image set, delete anything orphaned.
    const nextCover = args.coverImage !== undefined ? args.coverImage ?? undefined : product.coverImage;
    const nextGallery = args.galleryImages !== undefined ? args.galleryImages : (product.galleryImages ?? []);
    if (args.coverImage !== undefined || args.galleryImages !== undefined) {
      const before = new Set<Id<"_storage">>([
        ...(product.coverImage ? [product.coverImage] : []),
        ...(product.galleryImages ?? []),
      ]);
      const after = new Set<Id<"_storage">>([
        ...(nextCover ? [nextCover] : []),
        ...nextGallery,
      ]);
      for (const id of before) {
        if (!after.has(id)) await ctx.storage.delete(id);
      }
      patch.coverImage = nextCover;
      patch.galleryImages = nextGallery;
    }

    await ctx.db.patch(args.productId, patch);
    await audit(ctx, shopId, "product.update", `product:${args.productId}`);
  },
});

export const setProductActive = mutation({
  args: { token: v.string(), productId: v.id("products"), isActive: v.boolean() },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const product = await ctx.db.get(args.productId);
    if (!product || product.shopId !== shopId) throw new Error("Product not found.");
    if (args.isActive && product.type === "digital" && !product.digitalAsset?.trim()) {
      throw new Error("Add a digital access link before activating this product.");
    }
    await ctx.db.patch(args.productId, { isActive: args.isActive });
    await audit(ctx, shopId, args.isActive ? "product.activate" : "product.deactivate", `product:${args.productId}`);
  },
});

export const addVariant = mutation({
  args: {
    token: v.string(),
    productId: v.id("products"),
    name: v.string(),
    priceDelta: v.number(),
    inventory: v.number(),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const product = await ctx.db.get(args.productId);
    if (!product || product.shopId !== shopId) throw new Error("Product not found.");
    const variantId = await ctx.db.insert("variants", {
      productId: args.productId,
      name: args.name,
      priceDelta: args.priceDelta,
      inventory: args.inventory,
    });
    await audit(ctx, shopId, "variant.create", `variant:${variantId}`);
    return { variantId };
  },
});

/** Restock / rename / re-price a variant (FR-2). Inventory edits flow live to the storefront. */
export const updateVariant = mutation({
  args: {
    token: v.string(),
    variantId: v.id("variants"),
    name: v.optional(v.string()),
    priceDelta: v.optional(v.number()),
    inventory: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const variant = await ctx.db.get(args.variantId);
    if (!variant) throw new Error("Variant not found.");
    const product = await ctx.db.get(variant.productId);
    if (!product || product.shopId !== shopId) throw new Error("Variant not found.");

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name;
    if (args.priceDelta !== undefined) patch.priceDelta = args.priceDelta;
    if (args.inventory !== undefined) patch.inventory = Math.max(0, Math.floor(args.inventory));
    await ctx.db.patch(args.variantId, patch);
    await audit(ctx, shopId, "variant.update", `variant:${args.variantId}`);
  },
});

// ---------------------------------------------------------------------------
// Orders, audit & outbox (pages 4.2 / 4.5 / 4.6)
// ---------------------------------------------------------------------------

/** Recent orders across rails, newest first. */
export const recentOrders = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .order("desc")
      .take(30);
    return orders
      .map((o) => ({
        _id: o._id,
        orderNumber: o.orderNumber ?? null,
        status: o.status,
        total: o.total,
        currency: o.currency,
        rail: o.lines[0]?.type === "digital" ? "stars" : "ton",
      }));
  },
});

/** Audit log, newest first (NFR-5). */
export const auditEntries = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const rows = await ctx.db
      .query("auditLog")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .order("desc")
      .take(50);
    return rows.map((a) => ({
      action: a.action,
      entity: a.entity,
      actor: a.actor,
      at: a.at,
    }));
  },
});

/** Notifications the outbox gave up on (FR-19) — surfaced for retry. */
export const failedNotifications = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_shop_status_next", (q) => q.eq("shopId", shopId).eq("status", "failed"))
      .take(100);
    return rows.map((n) => ({ _id: n._id, body: n.body, attempts: n.attempts }));
  },
});

export const retryNotification = mutation({
  args: { token: v.string(), notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const notification = await ctx.db.get(args.notificationId);
    if (!notification || notification.shopId !== shopId) throw new Error("Notification not found.");
    await ctx.db.patch(args.notificationId, { status: "queued", attempts: 0, nextAttemptAt: Date.now() });
  },
});

// ---------------------------------------------------------------------------
// Home / overview, search & settings (page 4.2 home, shop config)
// ---------------------------------------------------------------------------

/** Dashboard home: the numbers an operator opens the app to check, plus what needs action. */
export const overview = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const shop = await ctx.db.get(shopId);
    const since = Date.now() - 24 * 60 * 60 * 1000;

    const orders = await ctx.db
      .query("orders")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .take(1000);
    const paidStatuses = new Set(["paid", "processing", "shipped", "completed"]);
    let revenue24h = 0;
    let toShip = 0;
    let awaiting = 0;
    for (const o of orders) {
      if (paidStatuses.has(o.status) && o._creationTime >= since) revenue24h += o.total;
      if (o.status === "paid" || o.status === "shipped") toShip++;
      if (o.status === "pending_payment" || o.status === "underpaid") awaiting++;
    }

    const products = await ctx.db
      .query("products")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .take(500);
    let lowStock = 0;
    for (const p of products) {
      if (p.type !== "physical" || !p.isActive) continue;
      const variants = await ctx.db
        .query("variants")
        .withIndex("by_product", (q) => q.eq("productId", p._id))
        .take(100);
      const stock = variants.reduce((s, v) => s + v.inventory, 0);
      if (stock <= (p.lowStockThreshold ?? 5)) lowStock++;
    }

    const unmatched = (await ctx.db.query("tonUnmatchedPayments").take(1000)).length;
    const audit = await ctx.db
      .query("auditLog")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .order("desc")
      .take(6);
    const recent = audit
      .map((a) => ({ action: a.action, entity: a.entity, at: a.at }));

    return {
      currency: shop?.currency ?? "TON",
      revenue24h,
      toShip,
      awaiting,
      lowStock,
      unmatched,
      totalOrders: orders.length,
      liveProducts: products.filter((p) => p.isActive).length,
      recent,
      tonWalletSet: Boolean(shop?.tonWallet),
    };
  },
});

/** Owner search across products (name/SKU) and orders (number). */
export const search = query({
  args: { token: v.string(), q: v.string() },
  handler: async (ctx, { token, q }) => {
    const shopId = await requireOwner(ctx, token);
    const term = q.trim().toLowerCase();
    if (!term) return { products: [], orders: [] };

    const products = (
      await ctx.db.query("products").withIndex("by_shop", (x) => x.eq("shopId", shopId)).take(200)
    )
      .filter((p) => p.name.toLowerCase().includes(term) || (p.sku ?? "").toLowerCase().includes(term))
      .slice(0, 8)
      .map((p) => ({ _id: p._id, name: p.name, type: p.type, isActive: p.isActive }));

    const orders = (
      await ctx.db.query("orders").withIndex("by_shop", (x) => x.eq("shopId", shopId)).take(500)
    )
      .filter((o) => String(o.orderNumber ?? "").includes(term))
      .slice(0, 8)
      .map((o) => ({ _id: o._id, orderNumber: o.orderNumber ?? null, status: o.status, total: o.total, currency: o.currency }));

    return { products, orders };
  },
});

export const shopSettings = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const shopId = await requireOwner(ctx, token);
    const shop = await ctx.db.get(shopId);
    if (!shop) return null;
    return {
      name: shop.name,
      currency: shop.currency,
      providerPack: shop.providerPack,
      tonWallet: shop.tonWallet ?? null,
      lowStockThreshold: shop.lowStockThreshold ?? null,
    };
  },
});

export const updateSettings = mutation({
  args: {
    token: v.string(),
    name: v.optional(v.string()),
    tonWallet: v.optional(v.union(v.string(), v.null())),
    lowStockThreshold: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const shopId = await requireOwner(ctx, args.token);
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name;
    if (args.tonWallet !== undefined) patch.tonWallet = args.tonWallet?.trim() || undefined;
    if (args.lowStockThreshold !== undefined) patch.lowStockThreshold = args.lowStockThreshold ?? undefined;
    await ctx.db.patch(shopId, patch);
    await audit(ctx, shopId, "shop.settings", `shop:${shopId}`);
  },
});

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/**
 * Verify the owner passcode against OWNER_DASHBOARD_PASS_HASH.
 *
 * Preferred: set OWNER_PASS_SALT to verify with salted PBKDF2-SHA256 (slow, brute-force
 * resistant if the hash env ever leaks). Falls back to plain SHA-256 — the documented
 * skeleton default — when no salt is set, so existing deployments keep working unchanged.
 * Either way this is gated behind TOTP + a login rate limit; replace with an IdP for prod.
 */
async function verifyPasscode(passcode: string, storedHashHex: string): Promise<boolean> {
  const salt = process.env.OWNER_PASS_SALT;
  const expected = storedHashHex.trim().toLowerCase();
  const actual = salt ? await pbkdf2Hex(passcode, salt) : await sha256Hex(passcode);
  return timingSafeEqual(actual, expected);
}

async function pbkdf2Hex(passcode: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(enc.encode(passcode)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: toArrayBuffer(enc.encode(salt)), iterations: 210_000 },
    keyMaterial,
    256,
  );
  return toHex(new Uint8Array(bits));
}

async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", toArrayBuffer(enc)));
  return toHex(digest);
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(u8.byteLength);
  new Uint8Array(out).set(u8);
  return out;
}

function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return hex;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
