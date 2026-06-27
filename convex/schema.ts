import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Data model skeleton (Slice 0) — mirrors
 * `_bmad-output/specs/spec-telegram-storefront/data-model.md` and the PRD glossary.
 *
 * This file defines TABLES + INDEXES only. Business logic (mutations enforcing
 * idempotency, reservations, derived status) arrives in Slices 1–4. Single Shop
 * per deployment in v1.
 */
export default defineSchema({
  // The single merchant context (one per deployment in v1).
  shops: defineTable({
    name: v.string(),
    currency: v.string(), // from the active Provider Pack
    providerPack: v.string(), // "generic" | "sea"
  }),

  // Buyers — identified by Telegram identity (FR-1).
  users: defineTable({
    telegramId: v.string(),
    username: v.optional(v.string()),
    firstName: v.optional(v.string()),
  }).index("by_telegram_id", ["telegramId"]),

  // Short-lived server sessions minted after initData validation (FR-1).
  // Identity model (Slice 1 decision): opaque server session token, ~60 min TTL,
  // stored here and carried as an HttpOnly cookie. (Alternative: stateless JWT —
  // see slice-01-proof-path.md. This is the chosen, reversible default.)
  sessions: defineTable({
    userId: v.id("users"),
    token: v.string(),
    expiresAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_user", ["userId"]),

  // Owner auth (FR-18) — passcode + TOTP; production IdP recommended (§10.1).
  // v1 verifies against Convex env (OWNER_DASHBOARD_PASS_HASH / OWNER_TOTP_SECRET),
  // so this table is reserved for a future multi-owner model.
  owners: defineTable({
    shopId: v.id("shops"),
    passcodeHash: v.string(),
    totpSecret: v.string(),
  }).index("by_shop", ["shopId"]),

  // Owner dashboard sessions (skeleton — replace with an IdP for production, §10.1).
  ownerSessions: defineTable({
    shopId: v.id("shops"),
    token: v.string(),
    expiresAt: v.number(),
  }).index("by_token", ["token"]),

  // Rate limiting (NFR-8). Decision: a DEDICATED table (over reusing audit counters)
  // — clean separation, simple fixed-window counters keyed by action.
  rateLimits: defineTable({
    key: v.string(),
    count: v.number(),
    windowStart: v.number(),
  }).index("by_key", ["key"]),

  products: defineTable({
    shopId: v.id("shops"),
    name: v.string(),
    description: v.string(),
    type: v.union(v.literal("digital"), v.literal("physical")), // drives the Rail
    price: v.number(),
    currency: v.string(),
    // Product imagery lives in Convex File Storage (native uploads — no external CDN).
    // coverImage is the hero shown on cards + the gallery's first frame; galleryImages
    // are the additional shots (cover is NOT duplicated here). Both are _storage ids,
    // resolved to signed URLs inside queries via ctx.storage.getUrl(). galleryImages is
    // optional (code treats a missing value as []) for resilience against partial docs.
    coverImage: v.optional(v.id("_storage")),
    galleryImages: v.optional(v.array(v.id("_storage"))),
    isActive: v.boolean(),
    // Digital fulfillment payload (FR-13): a link/file delivered on a paid digital order.
    digitalAsset: v.optional(v.string()),
  })
    .index("by_shop", ["shopId"])
    .index("by_shop_active", ["shopId", "isActive"]),

  variants: defineTable({
    productId: v.id("products"),
    name: v.string(),
    priceDelta: v.number(),
    inventory: v.number(),
  }).index("by_product", ["productId"]),

  carts: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    // single-rail enforced in mutation (FR-6)
  }).index("by_shop_user", ["shopId", "userId"]),

  cartItems: defineTable({
    cartId: v.id("carts"),
    productId: v.id("products"),
    variantId: v.optional(v.id("variants")),
    quantity: v.number(),
  }).index("by_cart", ["cartId"]),

  // Short-lived holds preventing oversell (FR-9). availability = inventory − Σ active.
  reservations: defineTable({
    variantId: v.id("variants"),
    orderId: v.id("orders"),
    quantity: v.number(),
    status: v.union(v.literal("active"), v.literal("committed"), v.literal("released")),
    expiresAt: v.number(),
  })
    .index("by_variant", ["variantId"])
    .index("by_order", ["orderId"])
    .index("by_status_expiry", ["status", "expiresAt"]),

  orders: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    orderNumber: v.optional(v.number()), // assigned on payment (FR-11), gapless per shop
    status: v.union(
      v.literal("pending_payment"),
      v.literal("paid"),
      v.literal("processing"),
      v.literal("shipped"),
      v.literal("completed"),
      v.literal("cancelled"),
      v.literal("refunded"),
    ),
    // snapshot at creation — not re-read from catalog at fulfillment (FR-7/FR-8)
    lines: v.array(
      v.object({
        productId: v.id("products"),
        variantId: v.optional(v.id("variants")),
        type: v.union(v.literal("digital"), v.literal("physical")),
        unitPrice: v.number(),
        currency: v.string(),
        quantity: v.number(),
      }),
    ),
    total: v.number(),
    currency: v.string(),
    shippingAddress: v.optional(v.any()),
    // Short random nonce bound into the signed Stars invoice payload (FR-8).
    paymentNonce: v.optional(v.string()),
  })
    .index("by_shop", ["shopId"])
    .index("by_user", ["userId"])
    .index("by_shop_status", ["shopId", "status"]),

  // Money movement, deduplicated by idempotency key `<rail>:<externalId>` (FR-10).
  payments: defineTable({
    orderId: v.id("orders"),
    rail: v.union(v.literal("stars"), v.literal("card")),
    idempotencyKey: v.string(), // e.g. "stars:<charge_id>"
    amount: v.number(),
    currency: v.string(),
    status: v.union(v.literal("succeeded"), v.literal("refunded")),
  })
    .index("by_order", ["orderId"])
    .index("by_idempotency_key", ["idempotencyKey"]),

  // Physical fulfillment unit; Order status is DERIVED from this (FR-16).
  shipments: defineTable({
    orderId: v.id("orders"),
    status: v.union(
      v.literal("pending"),
      v.literal("dispatched"),
      v.literal("in_transit"),
      v.literal("out_for_delivery"),
      v.literal("delivered"),
      v.literal("failed"),
      v.literal("returned"),
    ),
    trackingUrl: v.optional(v.string()),
    carrier: v.optional(v.string()),
    podPhoto: v.optional(v.string()),
    events: v.array(v.object({ status: v.string(), at: v.number(), note: v.optional(v.string()) })),
  }).index("by_order", ["orderId"]),

  // Digital entitlement — revocable on refund (FR-13).
  grants: defineTable({
    orderId: v.id("orders"),
    userId: v.id("users"),
    assetRef: v.string(), // R2 key or link
    status: v.union(v.literal("active"), v.literal("revoked")),
  })
    .index("by_order", ["orderId"])
    .index("by_user", ["userId"]),

  // Transactional outbox — buyer notifications, drained with retry (FR-19, never fire-and-forget).
  notifications: defineTable({
    userId: v.id("users"),
    telegramId: v.string(),
    body: v.string(),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
    attempts: v.number(),
    nextAttemptAt: v.number(),
  }).index("by_status_next", ["status", "nextAttemptAt"]),

  // Audit trail — every sensitive mutation (FR-18, NFR-5).
  auditLog: defineTable({
    shopId: v.id("shops"),
    actor: v.string(),
    action: v.string(),
    entity: v.string(),
    at: v.number(),
  }).index("by_shop", ["shopId"]),

  // Gapless per-Shop sequential counters (e.g. order numbers, FR-11).
  counters: defineTable({
    shopId: v.id("shops"),
    name: v.string(), // "order_number"
    value: v.number(),
  }).index("by_shop_name", ["shopId", "name"]),
});
