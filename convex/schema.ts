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
    providerPack: v.string(), // "generic" | "sea" | "ton"
    // Receiving TON wallet (friendly address) for on-chain physical payments. The
    // watcher polls this address; buyers send the exact amount + the order's memo here.
    tonWallet: v.optional(v.string()),
    lowStockThreshold: v.optional(v.number()), // default low-stock warning level (S3)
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
    .index("by_user", ["userId"])
    .index("by_expires_at", ["expiresAt"]),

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
    // Merchandising (S3, Shopify-parity): SKU, an optional "was" price for a
    // strike-through, and the stock level at which the low-stock chip turns amber.
    sku: v.optional(v.string()),
    compareAtPrice: v.optional(v.number()),
    lowStockThreshold: v.optional(v.number()),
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
    .index("by_variant_status", ["variantId", "status"])
    .index("by_order", ["orderId"])
    .index("by_status_expiry", ["status", "expiresAt"]),

  orders: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    orderNumber: v.optional(v.number()), // assigned on payment (FR-11), gapless per shop
    status: v.union(
      v.literal("pending_payment"),
      v.literal("underpaid"), // TON: funds arrived but below the invoice total (FR-TON)
      v.literal("paid"),
      v.literal("processing"),
      v.literal("shipped"),
      v.literal("completed"),
      v.literal("cancelled"),
      v.literal("expired"), // TON: payment window lapsed with no (sufficient) funds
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
    shippingAddress: v.optional(
      v.object({
        name: v.optional(v.string()),
        line1: v.optional(v.string()),
        line2: v.optional(v.string()),
        city: v.optional(v.string()),
        state: v.optional(v.string()),
        postcode: v.optional(v.string()),
        country: v.optional(v.string()),
        phone: v.optional(v.string()),
      }),
    ),
    // Short random nonce bound into the signed Stars invoice payload (FR-8).
    paymentNonce: v.optional(v.string()),
    // TON on-chain payment binding (physical rail). The buyer must send EXACTLY
    // `tonAmountNano` nanotons carrying `paymentMemo` as the transfer comment, before
    // `paymentExpiresAt`. The watcher matches an inbound tx to this order by memo.
    paymentMemo: v.optional(v.string()),
    tonAmountNano: v.optional(v.string()), // exact expected amount, nanotons (10^-9 TON)
    paymentExpiresAt: v.optional(v.number()),
    amountPaidNano: v.optional(v.string()), // running total received (under/overpayment)
    payerTonAddress: v.optional(v.string()), // payer's address, for a manual on-chain refund
  })
    .index("by_shop", ["shopId"])
    .index("by_user", ["userId"])
    .index("by_shop_status", ["shopId", "status"])
    .index("by_payment_memo", ["paymentMemo"]),

  // Money movement, deduplicated by idempotency key `<rail>:<externalId>` (FR-10).
  // For TON the externalId is the globally-unique transaction hash (account+lt).
  payments: defineTable({
    orderId: v.id("orders"),
    rail: v.union(v.literal("stars"), v.literal("card"), v.literal("ton")),
    idempotencyKey: v.string(), // e.g. "stars:<charge_id>" | "ton:<tx_hash>"
    amount: v.number(),
    currency: v.string(),
    status: v.union(v.literal("succeeded"), v.literal("refunded")),
  })
    .index("by_order", ["orderId"])
    .index("by_idempotency_key", ["idempotencyKey"]),

  // Durable retry queue for automatic Stars refunds. A failed Telegram refund call
  // must not leave a duplicate/mismatched charge with no follow-up path.
  refundJobs: defineTable({
    userId: v.id("users"),
    chargeId: v.string(),
    status: v.union(v.literal("queued"), v.literal("succeeded"), v.literal("failed")),
    attempts: v.number(),
    nextAttemptAt: v.number(),
    lastError: v.optional(v.string()),
  })
    .index("by_status_next", ["status", "nextAttemptAt"])
    .index("by_charge_id", ["chargeId"]),

  // TON watcher cursor — the last processed (lt, hash) per receiving wallet, so the
  // poller resumes without reprocessing (docs.ton.org monitoring best practice).
  tonWatchCursor: defineTable({
    wallet: v.string(),
    lastLt: v.string(),
    lastHash: v.string(),
  }).index("by_wallet", ["wallet"]),

  // Quarantine: inbound TON with no matching/valid order (wrong/absent memo, or a
  // late payment to a settled order). Never auto-credited; surfaced to the owner.
  tonUnmatchedPayments: defineTable({
    txHash: v.string(),
    lt: v.string(),
    fromAddress: v.string(),
    amountNano: v.string(),
    comment: v.optional(v.string()),
    reason: v.string(), // "no_memo" | "no_order" | "order_settled" | "expired"
    at: v.number(),
  }).index("by_tx", ["txHash"]),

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
    assetRef: v.string(), // download/access link
    status: v.union(v.literal("active"), v.literal("revoked")),
  })
    .index("by_order", ["orderId"])
    .index("by_user", ["userId"]),

  // Transactional outbox — buyer notifications, drained with retry (FR-19, never fire-and-forget).
  notifications: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    telegramId: v.string(),
    body: v.string(),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
    attempts: v.number(),
    nextAttemptAt: v.number(),
  })
    .index("by_status_next", ["status", "nextAttemptAt"])
    .index("by_shop_status_next", ["shopId", "status", "nextAttemptAt"]),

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
