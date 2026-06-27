# Mobile-First Telegram Mini App Storefront on Convex

## Executive summary

- Build a mobile-first storefront as a Telegram Mini App (TMA) using Next.js 15, React, and Tailwind, with Convex as the realtime backend and Telegram Stars as the primary rail for digital goods.[^1][^2]
- Attach the Mini App to a bot via BotFather (configure Mini App URL, menu button, and inline web_app buttons) and rely on Telegram’s WebApp API (`tg.initData`, `MainButton`, `BackButton`, haptics, viewport APIs) for native-feeling mobile UX.[^3][^4][^1]
- Validate `initData` server-side in a Convex `httpAction` using the official HMAC-SHA256 algorithm with `WebAppData` as the key seed; enforce auth_date expiry and replay protection.[^5][^6][^1]
- Model all domain entities (users, shops, products, variants, carts, orders, payments, shipments, reviews, etc.) in Convex schema with appropriate secondary indexes, and use Convex queries/mutations/actions/httpActions/scheduled functions idiomatically.
- Use Convex reactivity (`useQuery` live subscriptions) to power live cart totals, inventory counts, and order status without polling in the Mini App client.[^2][^7]
- Implement payments as three rails: Telegram Stars (XTR) for digital goods and internal credit top-ups, optional TON-based payments for crypto-native users, and Stripe / card providers for physical goods; enforce Telegram’s policy that Stars are for digital products only.[^8][^9][^10]
- Handle Stars via Bot Payments: create invoices (`sendInvoice` or `createInvoiceLink`), answer `pre_checkout_query`, process `successful_payment`, and run the full flow inside Convex actions + httpActions; implement strict idempotency on payment webhooks.[^11][^12]
- For media, use Cloudflare R2 with presigned URLs for user-facing image uploads and CDN delivery, and optionally Convex File Storage for small internal assets; integrate via the `@convex-dev/r2` component or raw S3-compatible presigned URL generation.[^13][^14][^15]
- Provide an owner dashboard as a gated web UI (Next.js app routes) with passcode + TOTP auth, R2 upload flows, order management, refunds, discount management, and PostHog/Sentry wiring for observability.[^16][^17][^18][^19]
- Package everything as an open-source skeleton: clear repo layout, `.env.example`, setup runbook (BotFather, Stars/Stripe/TON, npx convex dev, local HTTPS tunnel for Telegram webhooks), plus a minimal “hello store” vertical slice (init → list 1 product → pay with Stars → record order → bot DM confirmation).

## Cross-check summary: fixes and additions (v2)

This revision keeps the original architecture intact and layers on corrections plus the two capabilities requested: customer-facing **order tracking** and an end-to-end **commerce lifecycle** pass. Items marked **[verified]** were confirmed against current Telegram/Convex docs during this review.

**Corrections (applied inline):**

- **Convex `httpAction` cannot touch the database directly.** The original `tmaAuth` example called `ctx.db.query` / `ctx.db.insert` inside an `httpAction`. Actions (including HTTP actions) run outside the transactional DB context and must delegate to `ctx.runQuery` / `ctx.runMutation`. Rewritten in [initData validation](#example-convex-httpaction-for-initdata-validation), with the DB work moved into an `internalMutation`. Also removed the invalid `args: {}` — `httpAction` takes `(ctx, request)` and has no args validator.
- **`handleStarsSuccessful` order lookup fixed.** It looked up an order by `_id` through a secondary index (`by_shop_createdAt`), which doesn't work; replaced with `ctx.db.get(orderId)` and typed the arg as `v.id("orders")`.
- **`/paysupport` is mandatory.** Telegram's developer ToS requires any bot selling digital goods via Stars to respond to `/paysupport`. Added to the payments notes and the runbook. **[verified]**
- **Stars payout economics surfaced.** Stars settle to TON via Fragment with a **~21-day hold**, and mobile-acquired Stars carry a large effective fee (Apple/Google IAP cut, commonly modeled near a third). Added to the new Payouts & settlement subsection so the economics aren't a production surprise. **[verified]**
- **`invoice_payload` is tiny (~1–128 bytes).** Encode a compact signed token (order id + nonce), not free text; decode and verify in the webhook.
- **Image processing in Convex.** `sharp` needs the Node runtime (`"use node";` actions), not the default V8 isolate; flagged Cloudflare Images / R2 edge transforms as the lower-friction path.

**Additions (new sections):**

- **[Order tracking & fulfillment](#order-tracking--fulfillment-customer--shop)** — expanded `shipments` model, a `shipmentEvents` timeline, a `deliveryProviders` preset table, SEA-aware delivery methods (GrabExpress / Lalamove / courier / pickup / digital), a paste-a-link + carrier-template tracking model, a live customer tracking screen, an owner dispatch workflow, proof-of-delivery, and event-driven notifications.
- **[Full commerce lifecycle & gap analysis](#full-commerce-lifecycle--gap-analysis)** — the complete customer↔owner journey with the missing pieces called out and given droppable schema: inventory reservations (anti-oversell), delivery fees / shipping zones, secure digital entitlements, human-readable order numbers, customer support threads, receipts & tax (TH VAT), payouts & settlement, customer-initiated cancellation, partial/split shipments, and a notification outbox for reliable delivery.

## High-level architecture

```mermaid
flowchart TD
  subgraph Telegram
    U[User in Telegram App]
    B[Bot]
    TMA[Mini App (WebView)]
  end

  subgraph Web
    Next[Next.js 15 Frontend\n(TMA UI + Owner Dashboard)]
  end

  subgraph Backend[Convex Backend]
    DB[(Convex DB)]
    Q[Queries]
    M[Mutations]
    A[Actions]
    H[httpActions]
    S[Scheduled Functions / Crons]
  end

  subgraph External
    TGAPI[Telegram Bot API\n(Stars, updates)]
    R2[(Cloudflare R2)]
    Stripe[Stripe / PSP]
    TON[TON RPC / Toncenter]
    PostHog[PostHog]
    Sentry[Sentry]
  end

  U <--> B
  U <--> TMA
  TMA <--> Next
  Next <--> DB
  Next <--> Q
  Next --> M

  H <--> TGAPI
  A <--> TGAPI
  A <--> Stripe
  A <--> TON
  A <--> R2

  DB <--> S

  Next --> PostHog
  Next --> Sentry
  A --> PostHog
  A --> Sentry

  B <--> TGAPI
  TGAPI --> H
```

## Sequence flows

### User init (Mini App launch)

```mermaid
sequenceDiagram
  participant TG as Telegram App
  participant MA as Mini App (Next.js)
  participant CV as Convex httpAction
  participant DB as Convex DB

  TG->>MA: Open Mini App with initData (tgWebAppData)
  MA->>MA: Read initData via @tma.js / WebApp API
  MA->>CV: POST /api/tma/auth (Authorization: tma <initDataRaw>)
  CV->>CV: Validate HMAC-SHA256 with bot token (WebAppData)
  CV->>CV: Check auth_date freshness, replay cache
  CV->>DB: Upsert user (by Telegram user id)
  CV-->>MA: { userId, sessionToken? }
  MA->>DB: Open live queries with Convex client (useQuery/useMutation)
```

### Stars top-up (credit ledger)

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Mini App
  participant B as Bot
  participant TG as Telegram
  participant CV as Convex
  participant DB as Convex DB

  U->>MA: Tap "Top up credits"
  MA->>CV: POST /payments/stars/topup (amount)
  CV->>B: Bot API createInvoiceLink(currency=XTR, prices)
  CV-->>MA: invoiceLink
  MA->>TG: WebApp.openInvoice(invoiceLink)
  TG->>U: Stars purchase UI
  TG->>B: pre_checkout_query
  B->>CV: webhook /telegram/webhook (pre_checkout_query)
  CV->>DB: Validate availability, mark pending
  CV->>B: answerPreCheckoutQuery(ok=true)
  TG->>B: successful_payment
  B->>CV: webhook (successful_payment)
  CV->>DB: Idempotent credit ledger: +credits, record payment
  CV->>U: Bot DM: "Top-up successful"
```

### Digital goods checkout with Stars

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Storefront
  participant CV as Convex
  participant DB as Convex DB
  participant B as Bot
  participant TG as Telegram

  U->>MA: Add product to cart
  MA->>CV: mutation.cart.addItem
  CV->>DB: Upsert cart + cartItems
  MA->>DB: useQuery cart, auto-updates totals

  U->>MA: Tap MainButton "Pay with Stars"
  MA->>CV: POST /checkout/digital (cartId)
  CV->>DB: Validate inventory, discounts, total
  CV->>B: createInvoiceLink(currency=XTR, payload=orderId)
  CV-->>MA: invoiceLink
  MA->>TG: openInvoice(invoiceLink)

  TG->>B: pre_checkout_query
  B->>CV: webhook
  CV->>DB: Check order still valid, hold inventory
  CV->>B: answerPreCheckoutQuery(ok=true)

  TG->>B: successful_payment
  B->>CV: webhook (successful_payment)
  CV->>DB: Idempotent finalize order, mark paid, create payment row, release inventory
  CV->>U: Bot DM with digital fulfillment (link / file / license)
  MA->>DB: Live order status query updates to "Paid"
```

### Physical goods checkout via Stripe

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Storefront
  participant CV as Convex
  participant DB as Convex DB
  participant Stripe as Stripe

  U->>MA: Checkout physical cart (shipping address, etc.)
  MA->>CV: mutation.checkout.createPhysicalOrder
  CV->>DB: Validate inventory, shipping, total; create order (status="pending_payment")
  CV->>Stripe: action.stripe.createCheckoutSession(orderId, amount)
  Stripe-->>CV: checkoutUrl
  CV-->>MA: { checkoutUrl }
  MA->>Stripe: Open external Stripe Checkout (in Mini App browser)
  Stripe->>U: Card payment UI
  Stripe->>CV: webhook /stripe/webhook (payment_intent.succeeded)
  CV->>DB: Idempotent finalize order, record payment, update inventory
  CV->>U: Optional Telegram bot DM "Order confirmed"
  MA->>DB: Live order status moves to "paid" / "processing"
```

### TON payment flow

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Storefront
  participant CV as Convex
  participant DB as Convex DB
  participant TON as Toncenter / TonAPI

  U->>MA: Choose "Pay with TON"
  MA->>CV: POST /checkout/ton (orderId)
  CV->>DB: Create payment record (status="pending", tonAddress/comment)
  CV-->>MA: { tonAddress, amount, comment/paymentId }
  U->>TON: Send TON to address with memo/comment

  loop monitor
    CV->>TON: action.ton.pollTransactions(tonAddress, lastLt)
    TON-->>CV: Transactions list
    CV->>CV: Match incoming tx by amount + comment
  end

  CV->>DB: Mark payment succeeded (idempotent), finalize order
  CV->>U: Bot DM "TON payment received, order confirmed"
```

## Telegram Mini App + Bot fundamentals

### BotFather and Mini App configuration

- Create a bot via @BotFather using `/newbot` to obtain the bot token.[^20]
- Configure the Mini App URL using `Configure Mini App` in Bot Settings (points to your deployed Vercel URL for the Next.js app).[^21]
- Set menu button behavior with `Menu Button → Specify web app` so users have a persistent button in the chat UI opening the Mini App.[^21]
- For inline launches, send messages with `InlineKeyboardButton` objects that include `web_app` or `web_app_info` (languages vary by SDK) referencing your Mini App URL; Telegram will pass full `initData` when launched from inline buttons.[^22][^23]
- The newer `keyboardButtonWebView` / `keyboardButtonSimpleWebView` TL constructors cover webview launches with or without user info; for authenticated flows use `keyboardButtonWebView` / inline `web_app` buttons so `initData` includes user identity.[^24]

### Telegram WebApp / @telegram-apps SDK usage

- Include the web app JS bridge: `<script src="https://telegram.org/js/telegram-web-app.js"></script>` in the HTML used by the Next.js app (or import via custom document or script tag) so `window.Telegram.WebApp` is available.[^3][^21]
- On load, call `WebApp.ready()` and often `WebApp.expand()` to get maximum viewport height, then synchronize viewport and safe area inset via SDK helpers (e.g. `@tma.js/sdk` or `@telegram-apps/sdk` components).[^25][^26]
- Use the MainButton as the primary checkout CTA: configure via `MainButton.setText(...)`, `MainButton.onClick(...)`, `MainButton.show()`; in the `@telegram-apps/sdk` components, initialize via `initMainButton()` and control visibility and click listeners via the returned object.[^27][^26]
- Use BackButton for in-app navigation (e.g., leaving checkout back to cart) via `BackButton.show()` and `BackButton.onClick(...)`; again, `initBackButton()` in `@telegram-apps/sdk` is the typed wrapper.[^28][^26]
- Trigger haptic feedback on key events (add-to-cart, checkout success) with `HapticFeedback.impactOccurred('light' | 'medium' | 'heavy')` or `notificationOccurred('success' | 'error')` for a native feel.[^3]
- Use `contentSafeAreaInset` / `safeAreaInset` from the SDK’s viewport component to adjust bottom padding so content is not obscured by the WebApp header or device notches.[^28][^25]

### initData validation in Convex httpAction

Telegram Mini Apps pass a `tgWebAppData` (initData) string that must be validated server-side.[^1][^5]
The official algorithm:

1. Parse initData into key-value pairs, extract `hash`, and sort remaining pairs lexicographically by key.
2. Build data_check_string by concatenating `"<key>=<value>"` lines joined with `"\n"`.
3. Compute `secret_key = HMAC_SHA256("WebAppData", bot_token)`.[^6][^1]
4. Compute `HMAC_SHA256(data_check_string, secret_key)` and compare hex digest to `hash`.
5. Validate `auth_date` is within a max age (e.g., 24h) and reject older or replayed payloads.

`@tma-js/init-data-node` provides a high-level validator that implements this algorithm and supports max-age checking.[^29]

#### Example Convex httpAction for initData validation

```ts
// convex/http/auth.ts
import { httpAction } from "./_generated/server";
import { v } from "convex/values";
import crypto from "node:crypto";

function validateInitData(initData: string, botToken: string, maxAgeSeconds = 86400): {
  ok: boolean;
  data?: Record<string, string>;
  error?: string;
} {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false, error: "Missing hash" };

  // Extract and sort key=value pairs except hash
  const kv: string[] = [];
  let authDate: number | null = null;
  params.forEach((value, key) => {
    if (key === "hash") return;
    if (key === "auth_date") authDate = Number(value);
    kv.push(`${key}=${value}`);
  });
  kv.sort();
  const dataCheckString = kv.join("\n");

  // Compute secret key and data hash
  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const dataHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  if (dataHash !== hash) return { ok: false, error: "Hash mismatch" };

  if (!authDate) return { ok: false, error: "Missing auth_date" };
  const now = Math.floor(Date.now() / 1000);
  if (now - authDate > maxAgeSeconds) {
    return { ok: false, error: "auth_date expired" };
  }

  const data: Record<string, string> = {};
  params.forEach((value, key) => {
    if (key !== "hash") data[key] = value;
  });

  return { ok: true, data };
}

// IMPORTANT: httpAction takes (ctx, request) only — no `args` validator —
// and an ActionCtx has NO `ctx.db`. All reads/writes must go through
// ctx.runQuery / ctx.runMutation. Add `import { internal } from "./_generated/api";`
export const tmaAuth = httpAction(async (ctx, request) => {
  const authHeader = request.headers.get("authorization") || "";
  const [scheme, initDataRaw] = authHeader.split(" ");
  if (scheme !== "tma" || !initDataRaw) {
    return new Response("Unauthorized", { status: 401 });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN!;
  const { ok, data } = validateInitData(initDataRaw, botToken);
  if (!ok || !data) {
    return new Response("Forbidden", { status: 403 });
  }

  const userRaw = data["user"];
  if (!userRaw) return new Response("Forbidden", { status: 403 });
  const user = JSON.parse(userRaw);

  // Replay check + user upsert run together inside one transactional mutation.
  // The httpAction only orchestrates; it cannot touch the DB itself.
  let result;
  try {
    result = await ctx.runMutation(internal.users.upsertAndCheckReplay, {
      queryId: data["query_id"],
      telegramId: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.username,
      languageCode: user.language_code,
    });
  } catch {
    // The mutation throws on a replayed query_id; surface as forbidden.
    return new Response("Replay", { status: 403 });
  }

  // Stateless-per-request model: return minimal identity;
  // optionally mint a short-lived session token stored in Convex.
  return Response.json({
    userId: result.userId,
    telegramId: result.telegramId,
  });
});
```

The DB work lives in a transactional `internalMutation` (this is also where replay protection belongs, so the check-and-insert is atomic):

```ts
// convex/users.ts
import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const upsertAndCheckReplay = internalMutation({
  args: {
    queryId: v.optional(v.string()),
    telegramId: v.number(),
    firstName: v.string(),
    lastName: v.optional(v.string()),
    username: v.optional(v.string()),
    languageCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.queryId) {
      const seen = await ctx.db
        .query("tmaAuthReplays")
        .withIndex("by_query_id", (q) => q.eq("queryId", args.queryId!))
        .unique();
      if (seen) throw new Error("Replay detected");
      await ctx.db.insert("tmaAuthReplays", {
        queryId: args.queryId,
        createdAt: Date.now(),
      });
    }

    let existing = await ctx.db
      .query("users")
      .withIndex("by_telegram_id", (q) => q.eq("telegramId", args.telegramId))
      .unique();

    if (!existing) {
      const id = await ctx.db.insert("users", {
        telegramId: args.telegramId,
        firstName: args.firstName,
        lastName: args.lastName,
        username: args.username,
        languageCode: args.languageCode,
        createdAt: Date.now(),
      });
      existing = await ctx.db.get(id);
    } else {
      await ctx.db.patch(existing._id, { lastSeenAt: Date.now() });
    }

    return { userId: existing!._id, telegramId: existing!.telegramId };
  },
});
```

This follows the official algorithm and additionally enforces `auth_date` expiry and a basic replay cache via a dedicated table.[^5][^6][^1]

Ed25519-based third-party validators (e.g., external services verifying initData signatures) exist but are not required when you control the bot token; the HMAC scheme is the recommended path in current Telegram docs.[^1][^5]

## Convex architecture and data model

### Tables and indexes (schema overview)

A representative Convex schema in TypeScript:

```ts
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    telegramId: v.number(),
    firstName: v.string(),
    lastName: v.optional(v.string()),
    username: v.optional(v.string()),
    languageCode: v.optional(v.string()),
    createdAt: v.number(),
    lastSeenAt: v.optional(v.number()),
  })
    .index("by_telegram_id", ["telegramId"]),

  userBalances: defineTable({
    userId: v.id("users"),
    availableCredits: v.number(), // internal credits from Stars / TON
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  ledgerEntries: defineTable({
    userId: v.id("users"),
    type: v.union(
      v.literal("credit"),
      v.literal("debit")
    ),
    source: v.string(), // "stars_topup", "ton_payment", "order_spend"
    amount: v.number(),
    balanceAfter: v.number(),
    referenceId: v.optional(v.string()), // paymentId/orderId
    createdAt: v.number(),
  })
    .index("by_user_createdAt", ["userId", "createdAt"])
    .index("by_reference", ["referenceId"]),

  shops: defineTable({
    ownerUserId: v.id("users"),
    slug: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    currency: v.string(), // e.g. "USD", "THB"
    createdAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_owner", ["ownerUserId"]),

  products: defineTable({
    shopId: v.id("shops"),
    title: v.string(),
    description: v.optional(v.string()),
    type: v.union(
      v.literal("digital"),
      v.literal("physical"),
      v.literal("credit_pack")
    ),
    imageUrl: v.optional(v.string()),
    r2Key: v.optional(v.string()), // for R2 storage
    priceMinor: v.number(), // price in minor units or Stars
    starsPrice: v.optional(v.number()), // for digital goods in XTR
    isActive: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_shop", ["shopId"])
    .index("by_shop_active", ["shopId", "isActive"]),

  productVariants: defineTable({
    productId: v.id("products"),
    sku: v.string(),
    name: v.string(),
    extraPriceMinor: v.number(), // delta vs base price
    inventory: v.number(),
    createdAt: v.number(),
  })
    .index("by_product", ["productId"])
    .index("by_sku", ["sku"]),

  carts: defineTable({
    userId: v.id("users"),
    shopId: v.id("shops"),
    status: v.union(
      v.literal("active"),
      v.literal("converted"),
      v.literal("abandoned")
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_status", ["userId", "status"])
    .index("by_updatedAt", ["updatedAt"]),

  cartItems: defineTable({
    cartId: v.id("carts"),
    productId: v.id("products"),
    variantId: v.optional(v.id("productVariants")),
    quantity: v.number(),
    unitPriceMinor: v.number(),
    createdAt: v.number(),
  })
    .index("by_cart", ["cartId"]),

  discountCodes: defineTable({
    shopId: v.id("shops"),
    code: v.string(),
    type: v.union(v.literal("percent"), v.literal("fixed")),
    value: v.number(),
    maxUses: v.optional(v.number()),
    usedCount: v.number(),
    validFrom: v.optional(v.number()),
    validTo: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_shop_code", ["shopId", "code"]),

  addresses: defineTable({
    userId: v.id("users"),
    fullName: v.string(),
    line1: v.string(),
    line2: v.optional(v.string()),
    city: v.string(),
    state: v.optional(v.string()),
    postalCode: v.string(),
    country: v.string(),
    phone: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"]),

  orders: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    cartId: v.id("carts"),
    type: v.union(
      v.literal("digital"),
      v.literal("physical"),
      v.literal("credit_topup")
    ),
    status: v.union(
      v.literal("pending_payment"),
      v.literal("paid"),
      v.literal("processing"),
      v.literal("shipped"),
      v.literal("completed"),
      v.literal("cancelled"),
      v.literal("refunded")
    ),
    currency: v.string(),
    subtotalMinor: v.number(),
    discountMinor: v.number(),
    shippingMinor: v.number(),
    totalMinor: v.number(),
    shippingAddressId: v.optional(v.id("addresses")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_createdAt", ["userId", "createdAt"])
    .index("by_shop_createdAt", ["shopId", "createdAt"])
    .index("by_status", ["status"]),

  orderItems: defineTable({
    orderId: v.id("orders"),
    productId: v.id("products"),
    variantId: v.optional(v.id("productVariants")),
    quantity: v.number(),
    unitPriceMinor: v.number(),
    lineTotalMinor: v.number(),
  })
    .index("by_order", ["orderId"]),

  payments: defineTable({
    orderId: v.id("orders"),
    userId: v.id("users"),
    rail: v.union(
      v.literal("stars"),
      v.literal("stripe"),
      v.literal("ton"),
      v.literal("internal_credits")
    ),
    status: v.union(
      v.literal("pending"),
      v.literal("succeeded"),
      v.literal("failed"),
      v.literal("refunded")
    ),
    amountMinor: v.number(),
    currency: v.string(), // "XTR" for Stars
    externalId: v.optional(v.string()), // Telegram charge id, Stripe payment_intent id, TON tx hash
    idempotencyKey: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_order", ["orderId"])
    .index("by_external", ["rail", "externalId"])
    .index("by_idempotency", ["idempotencyKey"]),

  // Delivery taxonomy is SEA-aware: on-demand (Grab/Lalamove/Lineman),
  // courier (J&T, Flash, Kerry, Ninja Van, Thailand Post, GHN/GHTK),
  // self-pickup, in-person handoff, and digital (no shipment row).
  shipments: defineTable({
    orderId: v.id("orders"),
    shopId: v.id("shops"),
    deliveryMethod: v.union(
      v.literal("on_demand"),  // GrabExpress, Lalamove, etc.
      v.literal("courier"),    // tracked parcel carriers
      v.literal("pickup"),     // customer collects in person
      v.literal("in_person"),  // owner / own rider hands off
      v.literal("digital")     // no physical shipment
    ),
    providerId: v.optional(v.id("deliveryProviders")), // preset, if used
    carrierName: v.optional(v.string()),   // free-text fallback ("J&T Express")
    trackingNumber: v.optional(v.string()),
    trackingUrl: v.optional(v.string()),   // pasted link OR built from template
    driverName: v.optional(v.string()),
    driverPhone: v.optional(v.string()),
    pickupLocation: v.optional(v.string()),
    pickupCode: v.optional(v.string()),    // collection PIN for pickup orders
    status: v.union(
      v.literal("pending"),          // created, not yet dispatched
      v.literal("ready_for_pickup"),
      v.literal("dispatched"),       // handed to courier / driver assigned
      v.literal("in_transit"),
      v.literal("out_for_delivery"),
      v.literal("delivered"),
      v.literal("failed"),           // a delivery attempt failed
      v.literal("cancelled"),
      v.literal("returned")
    ),
    estimatedDeliveryAt: v.optional(v.number()),
    proofOfDeliveryUrl: v.optional(v.string()), // R2 key (Grab/Lalamove photo)
    noteToCustomer: v.optional(v.string()),
    shippedAt: v.optional(v.number()),
    deliveredAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_order", ["orderId"])
    .index("by_shop_status", ["shopId", "status"])
    .index("by_tracking", ["trackingNumber"]),

  // Append-only timeline that powers the customer's live tracking screen.
  // One row per status change or owner note; never mutated after insert.
  shipmentEvents: defineTable({
    shipmentId: v.id("shipments"),
    orderId: v.id("orders"),
    status: v.string(),              // shipment status at the time of the event
    message: v.optional(v.string()), // human label: "Picked up by driver"
    location: v.optional(v.string()),
    source: v.union(
      v.literal("owner"),            // manual update from dashboard
      v.literal("system"),           // automated (e.g., reservation expiry)
      v.literal("carrier_webhook")   // future: carrier API push
    ),
    createdByUserId: v.optional(v.id("users")),
    createdAt: v.number(),
  })
    .index("by_shipment_createdAt", ["shipmentId", "createdAt"])
    .index("by_order_createdAt", ["orderId", "createdAt"]),

  // Per-shop (or global) carrier presets so the owner picks a provider and
  // enters only a tracking number; the storefront builds the tracking URL.
  deliveryProviders: defineTable({
    shopId: v.optional(v.id("shops")), // null = global preset
    name: v.string(),                  // "Flash Express", "Lalamove"
    type: v.union(v.literal("on_demand"), v.literal("courier")),
    country: v.optional(v.string()),   // "TH", "VN", "SG"
    // {tracking} is substituted with the tracking number, e.g.
    // "https://www.flashexpress.com/tracking/?se={tracking}"
    trackingUrlTemplate: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    isActive: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_shop", ["shopId"])
    .index("by_country", ["country"]),

  reviews: defineTable({
    orderId: v.id("orders"),
    productId: v.id("products"),
    userId: v.id("users"),
    rating: v.number(), // 1-5
    comment: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_product", ["productId"])
    .index("by_user", ["userId"]),

  wishlists: defineTable({
    userId: v.id("users"),
    productId: v.id("products"),
    createdAt: v.number(),
  })
    .index("by_user_product", ["userId", "productId"]),

  referralCodes: defineTable({
    shopId: v.id("shops"),
    code: v.string(),
    ownerUserId: v.id("users"),
    rewardType: v.union(v.literal("credit"), v.literal("discount")),
    rewardValue: v.number(),
    createdAt: v.number(),
  }).index("by_shop_code", ["shopId", "code"]),

  tmaAuthReplays: defineTable({
    queryId: v.string(),
    createdAt: v.number(),
  }).index("by_query_id", ["queryId"]),

  auditLog: defineTable({
    actorUserId: v.optional(v.id("users")),
    shopId: v.optional(v.id("shops")),
    action: v.string(),
    entity: v.string(),
    entityId: v.string(),
    meta: v.optional(v.any()),
    createdAt: v.number(),
  }).index("by_shop_createdAt", ["shopId", "createdAt"]),

  scheduledJobs: defineTable({
    type: v.string(), // "abandoned_cart_nudge", "stock_alert"
    payload: v.any(),
    scheduledAt: v.number(),
    createdAt: v.number(),
  }).index("by_type_scheduledAt", ["type", "scheduledAt"]),

});
```

This schema supports multi-shop, multi-rail payments, a double-entry-ish ledger, and growth features such as wishlists and referral codes.
Indexes are chosen to support common access paths: by user, by shop, by order, and by external payment identifiers.

### Where logic lives in Convex

- **Queries**: read-only, reactive functions used by Next.js client components via `useQuery` (catalog browsing, cart snapshot, order history, reviews, dashboard analytics).
- **Mutations**: transactional writes for cart updates, order creation, inventory changes, discounts, reviews, and internal ledger updates; these should be the only place that changes tables.[^7][^2]
- **Actions**: non-transactional, side-effecting operations like calling Telegram Bot API, Stripe, TON RPC, or Cloudflare R2; actions can be scheduled from mutations and can run longer, but are not automatically retried.[^30][^14]
- **httpActions**: HTTP entry points for Telegram webhooks (`/telegram/webhook`), payment webhooks (`/stripe/webhook`, TON webhook if using push), and auth endpoints (initData validation, R2 presign endpoints for owner dashboard uploads).[^31]
- **Scheduled functions / crons**: via `ctx.scheduler.runAt` / `runAfter` to send abandoned-cart nudges, back-in-stock alerts, and low-stock notifications; cron jobs configured in Convex dashboard for regular scans (e.g., nightly inventory consistency check).[^32][^33][^30]

### Convex reactivity

- Any component subscribing with `useQuery(api.carts.getActive, { userId })` will automatically recompute when mutations change underlying tables, eliminating client polling or manual invalidation.[^34][^2]
- This is ideal for:
  - live cart totals as the user adds/removes items
  - inventory badges that instantly reflect stock changes after purchases
  - order-tracking screens for buyers and dashboards for owners, updating in real time on status transitions.

### Idempotency patterns for payment webhooks

Use a dedicated `payments` table with indexes on `(rail, externalId)` and `idempotencyKey`:

- On receiving any webhook (Stars `successful_payment`, Stripe `payment_intent.succeeded`, TON transaction event):
  - Compute an idempotencyKey (e.g., `"stars:" + telegram_payment_charge_id`, `"stripe:" + payment_intent.id`, `"ton:" + tx.hash`).
  - Start a Convex mutation `payments.handleWebhook`.
  - In the mutation:
    - Query `payments` by `idempotencyKey`. If exists and status is already `succeeded` or `refunded`, exit early.
    - If not exists, insert a new `payments` doc with `pending` or directly `succeeded` depending on the rail, linking `orderId` and `userId`.
    - Apply ledger / order updates (set order status to `paid`, decrement inventory, insert ledger entry) inside the same mutation.
    - Update `payments.status` to `succeeded`.
- Because Convex mutations are executed exactly once and retried only on internal errors, this pattern protects against webhook retries and duplicate external events.[^30]

## User init and identity

### Stateless per request vs session tokens

Two patterns:

- **Stateless-per-request**: The Mini App sends `Authorization: tma <initDataRaw>` on every Convex-facing HTTP request (for httpActions) and the standard Convex WebSocket auth is handled with a short-lived JWT or custom header that the httpAction returns.
  - Pros: no server-side session state beyond Convex tables; replay protection and auth_date expiry are enforced each time; simple model.
  - Cons: initData base64 string is long, so avoid sending too frequently; need to derive a shorter `userId`/JWT for Convex client subscriptions.
- **Session token**: On first launch, `tmaAuth` validates initData and writes a `sessions` table row (not shown above) with a random token and TTL; client stores this in memory (Mini App context) and passes `Authorization: Bearer <sessionToken>` to Convex endpoint or uses it as the auth token for Convex client.
  - Pros: shorter headers; simpler from client; easy revocation (delete session row).
  - Cons: session lifecycle complexity and need to handle expiry.

Given Convex’s typical pattern of using JWT identity tokens on the client, a hybrid approach works well: `tmaAuth` returns a Convex-compatible JWT for `ConvexReactClient` that encodes the `userId` and expires in, say, 30–60 minutes; the Mini App silently refreshes this token via `tmaAuth` when needed.[^2]

## Payments

### Telegram Stars (XTR) for digital goods

Telegram Stars are a virtual in-app currency for digital goods and services sold by bots and Mini Apps.[^12][^8]
Key details:

- Stars use `currency="XTR"` in Bot Payments API methods.[^11][^12]
- Stars are compliant with Apple/Google’s in-app purchase policies and are reserved for digital products: e-books, subscriptions, digital items, etc.[^9][^8]
- For Stars payments:
  - Use `sendInvoice` to send a payment message directly in chat, or `createInvoiceLink` for a reusable link you open from the Mini App via `WebApp.openInvoice()`.[^35][^11]
  - Handle `pre_checkout_query` updates (Bot API) by calling `answerPreCheckoutQuery` (or the equivalent in your library) to approve or reject the payment.[^12][^11]
  - Process `successful_payment` messages containing `telegram_payment_charge_id`, `currency` (`XTR`), `total_amount`, and your `invoice_payload` identifying the order or top-up.[^11][^12]
  - Refunds: use Stars refund methods (e.g., `refundStarPayment`) to reverse transactions initiated through Stars.[^36][^37]
  - **`/paysupport` is mandatory.** Telegram's developer ToS requires every bot selling digital goods via Stars to respond to the `/paysupport` command; wire it to a handler that looks up the user's recent orders and explains how to request a refund. **[verified]**
  - **Keep `invoice_payload` small and structured.** It is limited to roughly 1–128 bytes, so encode a compact, signed token (e.g. `JSON.stringify({ t: "order", id, n })` where `n` is a nonce) rather than free text; decode and verify it in the webhook before trusting the order id.
  - **Wait for `successful_payment`, never `pre_checkout_query`, to fulfill.** Answering pre-checkout only authorizes the charge; deliver goods only after the `successful_payment` update arrives. Also answer `pre_checkout_query` within ~10 seconds, so keep that path fast (validate against already-loaded state, avoid slow external calls).

#### Convex webhook handling pattern

Use `convex-telegram` component to integrate Telegram Bot API and webhook routing directly in Convex.[^38]

```ts
// convex/telegram.ts
import { internalAction, action } from "./_generated/server";
import { v } from "convex/values";
import { telegram } from "convex-telegram"; // fictional import name from component
import { api } from "./_generated/api";

export const setupWebhook = action({
  args: {},
  handler: async (ctx) => {
    const bot = telegram.useBot(ctx);
    await bot.setupWebhook(); // registers Convex httpAction URL as webhook
  },
});

export const handleUpdate = internalAction({
  args: { update: v.any() },
  handler: async (ctx, { update }) => {
    const bot = telegram.useBot(ctx);

    if (update.pre_checkout_query) {
      const q = update.pre_checkout_query;
      // Optionally validate inventory/price
      await bot.api.answerPreCheckoutQuery({
        pre_checkout_query_id: q.id,
        ok: true,
      });
      return;
    }

    if (update.message?.successful_payment) {
      const payment = update.message.successful_payment;
      const orderId = payment.invoice_payload; // encode orderId or topup id
      const externalId = payment.telegram_payment_charge_id;
      const amount = payment.total_amount;

      await ctx.runMutation(api.payments.handleStarsSuccessful, {
        orderId,
        externalId,
        amount,
        currency: payment.currency, // "XTR"
      });
    }
  },
});
```

Bind `handleUpdate` to the Convex HTTP router via the `convex-telegram` component, which verifies the webhook secret token and hands off updates.[^38]

#### Idempotent crediting for Stars

```ts
// convex/payments.ts
import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const handleStarsSuccessful = mutation({
  args: {
    orderId: v.id("orders"),
    externalId: v.string(),
    amount: v.number(),
    currency: v.string(), // "XTR"
  },
  handler: async (ctx, args) => {
    const idempotencyKey = `stars:${args.externalId}`;

    const existing = await ctx.db
      .query("payments")
      .withIndex("by_idempotency", (q) =>
        q.eq("idempotencyKey", idempotencyKey)
      )
      .unique();

    if (existing && existing.status === "succeeded") {
      return; // already processed
    }

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");

    const paymentId = existing?._id ??
      (await ctx.db.insert("payments", {
        orderId: order._id,
        userId: order.userId,
        rail: "stars",
        status: "pending",
        amountMinor: args.amount,
        currency: args.currency,
        externalId: args.externalId,
        idempotencyKey,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }));

    // Update order status and inventory
    if (order.status === "pending_payment") {
      await ctx.db.patch(order._id, {
        status: "paid",
        updatedAt: Date.now(),
      });

      // Inventory decrement per orderItems
      const items = await ctx.db
        .query("orderItems")
        .withIndex("by_order", (q) => q.eq("orderId", order._id))
        .collect();

      for (const item of items) {
        if (!item.variantId) continue;
        const variant = await ctx.db.get(item.variantId);
        if (!variant) continue;
        await ctx.db.patch(variant._id, {
          inventory: variant.inventory - item.quantity,
        });
      }
    }

    await ctx.db.patch(paymentId, {
      status: "succeeded",
      updatedAt: Date.now(),
    });
  },
});
```

> Fixed: the lookup now uses the primary `_id` via `ctx.db.get`. For this to work, `handleUpdate` must encode the order `_id` (plus a nonce for replay safety) into `invoice_payload`, then pass it through unchanged.

### Internal credit/ledger model

- Represent Stars purchases as ledger credits, optionally denominated in internal credits (1 Star = N credits) for flexible pricing across products and currencies.
- Use a double-entry flavour: for each order, insert for the user a debit entry and for the shop a credit entry, plus optionally a platform fee row; store `balanceAfter` for quick reads.
- Credits flow:
  - User purchases Stars-pack product (Stars rail) → ledger `credit` entry with source `stars_topup`.
  - User spends credits on digital products → ledger `debit` entries with source `order_spend`, plus `payments` record with rail `internal_credits`.
  - Refunds reverse with opposite-type ledger entries referencing the original payment.

This gives you a unified view of balances while still respecting Telegram’s policy that Stars cover digital goods and the underlying Stars–fiat settlement is through Telegram/Fragment.[^8][^9]

### TON payment rail

- Use TON for optional crypto payments, keeping it clearly separate from Stars.
- Two main designs:[^39][^40]
  - Single address + memo/comment-based identification: one TON address, user includes an order-specific comment; server monitors transactions, parses comments, and matches to orders.
  - Unique address per order: derive a new wallet address (subwallet) per order and match by address; more robust, requires consolidation sweeps.
- A simple implementation is the memo-based variant using Toncenter JSON-RPC or TonAPI:
  - On checkout:
    - Generate a unique `paymentId` and `comment`.
    - Persist `tonAddress` (single address) and `expectedAmountNano` in `payments` row.
  - Periodically run an action to poll new transactions for the address with a cursor (`lastLt`), parse incoming internal messages, and match by comment + amount.[^40]
  - Once matched and not bounced, mark payment succeeded and finalize order.

Ensure user education in the Mini App: show the exact comment and warn that omitting it may delay or fail automatic recognition.

### Physical goods: policy boundary and Stripe

- Telegram’s own announcement and community docs emphasize that Stars are designed for **digital goods and services**, whereas **physical goods** must continue to use regular currencies and external payment providers.[^9][^8]
- Policy boundary:
  - Digital goods, subscriptions, paid channels, software licenses, downloadable items: **Stars-only** inside Telegram (no direct card forms to avoid policy conflicts with app stores).
  - Physical goods (merch, food delivery, etc.) and offline services: use PSPs like Stripe, YooMoney, etc. via Bot Payments (card rails) or external checkout pages; do not use Stars as the primary settlement rail.
- Implementation:
  - For digital-only orders: default to Stars or internal credits (backed by Stars), optionally allow TON.
  - For physical orders: default to Stripe or another PSP with `currency` in ISO 4217 (e.g. `"USD"`), and use Telegram’s providers or direct Stripe Checkout opened from the Mini App.

#### Payment rail decision matrix

| Product type | Telegram policy alignment | Recommended rail(s) | Notes |
|--------------|---------------------------|---------------------|-------|
| Pure digital good (ebook, template, license) | Must use Stars; card-only for digital content can violate app store policy | Stars (XTR) via Bot Payments; internal credits backed by Stars | Deliver via bot DM or Mini App download after `successful_payment`.[^8][^11] |
| Digital subscription / channel access | Stars-only subscription models | Stars recurring (subscription_period) or one-off access passes | Use Stars subscription features where available; manage access in Convex.[^8][^11] |
| In-app digital credits | Top-ups via Stars; spending via internal ledger | Stars for top-up → internal credit ledger | Never allow cash-out directly to users; withdraw as seller via Fragment.[^8] |
| Physical product shipment | Use traditional payment providers | Stripe / PSP via card; optional local COD | Do not charge with Stars; physical goods remain card/cash rails.[^8][^9] |
| Mixed basket (digital + physical) | Avoid mixing rails | Split into two orders: one digital (Stars), one physical (Stripe) | Simpler compliance and accounting. |
| Crypto-native digital sale | Stars or TON | TON for users who prefer on-chain; still offer Stars for in-app buyers | Show explicit disclaimer and on-chain confirmation step.[^40] |

> Anything physical should not be settled in Stars; treat Stars as digital credits compliant with app store rules.

## Storefront (consumer Mini App)

### Catalog and search UX

- Landing view: featured collections and products for a given shop.
- Convex queries:
  - `products.listByShop` with filters for `type`, price range, tags, and search text.
  - `productVariants.listByProduct` for variant selection (size, color, etc.).
- For search, use simple `LIKE` / `includes` queries on lowercased fields or integrate external search later.
- Use Tailwind to create card-based layout respecting `contentSafeAreaInset` bottom padding.

### Cart, discount codes, checkout

- Persistent cart is keyed by `userId` + `shopId`; on add-to-cart mutation:
  - Find or create `carts` row with `status="active"`.
  - Upsert `cartItems` row using `(cartId, productId, variantId)` as uniqueness constraint (enforced by query + conditional logic).
- On every cart change, client uses `useQuery(api.carts.getActiveWithTotals)` to recompute totals in real time; this query joins cart, items, products, variants, and discounts.
- Discount codes:
  - Entered at checkout, validated against `discountCodes` by `shopId` and `code` with date and `maxUses` checks.
  - For digital goods, discount reduces Stars or credit requirement; ensure final amount is integer in minor units (Stars have no decimals).[^12][^11]

### Shipping addresses and physical orders

- For physical goods checkout, show a form for shipping details; store as `addresses` row and reference in `orders.shippingAddressId`.
- Validate phone and postal code per target markets (e.g., TH/SG), but keep skeleton minimal.

### Order placement and status

- Digital checkout flow (Stars/internal credits/TON):
  - Create `orders` row with `type="digital"`, `status="pending_payment"` and associated `orderItems`.
  - For Stars/TON rails, payment completion transitions `orders.status` to `paid` and triggers fulfillment.
- Physical checkout (Stripe):
  - `orders.status="pending_payment"` until Stripe webhook marks it as `paid`.
  - Owner dashboard transitions statuses across `processing` → `shipped` → `completed`.
- Order history query: `orders.listByUser` with a nested query for `orderItems` and product metadata.

### Post-purchase bot DMs

- Use `convex-telegram` in actions scheduled from payment mutation to send confirmation messages:
  - Digital goods: send rich message with download link, license key, or channel join instructions.
  - Physical: send order summary and tracking link once shipment created.
- Because actions can be scheduled from mutations using `ctx.scheduler.runAfter(0, ...)`, you can keep the order mutation transactional and dispatch notifications asynchronously.[^30][^38]

## Owner/admin dashboard

### Authentication model

- For the skeleton, use a simple passcode + TOTP model rather than full OAuth:
  - Store hashed passcode and TOTP secret for shop owner(s) in Convex env / `shops` table (or better: in a separate `owners` table).
  - Next.js route handlers for `/owner/login` verify passcode and TOTP code and create a session cookie (HTTP-only) or JWT for Convex.
  - Convex functions check `ctx.auth` or session token payload for `ownerUserId` and `shopId`.

### Product CRUD and inventory

- Owner dashboard pages (Next.js app routes) call Convex mutations:
  - `products.create/update/delete`.
  - `productVariants.create/update/delete`.
- Implement soft delete for products (keep orders consistent) by toggling `isActive`.

### Image uploads with R2

Use Cloudflare R2 with presigned URLs (S3-compatible) or `@convex-dev/r2`.

#### Signed-upload flow via Convex action

```ts
// convex/media.ts
import { action } from "./_generated/server";
import { v } from "convex/values";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

export const createUploadUrl = action({
  args: {
    keyPrefix: v.string(), // e.g. "products/"
    contentType: v.string(),
  },
  handler: async (ctx, args) => {
    // TODO: auth check: ensure caller is shop owner
    const key = `${args.keyPrefix}${crypto.randomUUID()}`;

    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      ContentType: args.contentType,
    });

    const url = await getSignedUrl(r2, command, { expiresIn: 3600 }); // 1h

    return { url, key };
  },
});
```

Client-side in Next.js owner dashboard:

1. Call `createUploadUrl` with a content type.
2. Upload file via `fetch(presignedUrl, { method: "PUT", body: file, headers: { 'Content-Type': file.type }})`.
3. Once succeeded, save `r2Key`/public URL in `products` row.

#### R2 vs Convex File Storage

- **Convex File Storage**: built-in, simple `storage.generateUploadUrl()` and `storage.getUrl()`; good for smaller files and internal assets with short-lived URLs; note that URLs are unauthenticated bearer tokens and not CDN-optimized by default.[^15][^41]
- **R2**: ideal for product images and heavier media due to CDN, low egress, and custom domains; presigned URLs allow direct browser uploads without routing through Convex; fits better for a public storefront where you want fast, stable URLs.[^14][^13][^16]

Recommendation:

- Use Convex File Storage for small, non-public or ephemeral files (e.g. invoices PDFs, private exports, small admin-only assets).
- Use R2 for customer-facing product images and large media.

### Image optimization

- **`sharp` needs the Node runtime, not the default V8 isolate.** Convex actions run in a V8 isolate by default, which cannot load `sharp`'s native binary. If you must use `sharp` in Convex, put it in a Node action by adding the `"use node";` directive at the top of that action file; expect a heavier cold start.
- **Lower-friction path: transform at the edge.** Prefer Cloudflare Images (or R2 + Cloudflare image resizing) so you store one original and request derived sizes via URL params (e.g. `/cdn-cgi/image/width=400,format=auto/...`). This removes CPU-bound work from the backend entirely and serves WebP/AVIF automatically.
- Alternatively, downscale client-side before upload (`createImageBitmap` / `canvas`) and store only the final asset in R2.

### Order management, refunds, analytics

- Owner dashboard features:
  - Orders list + detail view: derived from `orders` and `orderItems` with filters by status and date.
  - Manual status transitions: `processing`, `shipped`, `completed`, `refunded` via Convex mutations; each change writes to `auditLog`.
  - Stars refunds: call Bot API `refundStarPayment` or equivalent from a Convex action, then update `payments` and ledger records.[^37]
  - Stripe refunds: call Stripe’s refund API via action, update `payments` and ledger.
- Sales analytics:
  - Use PostHog for funnels: add `posthog-js` provider in Next.js and capture events such as `product_viewed`, `add_to_cart`, `checkout_started`, `order_paid`, including Telegram user id and shop id.[^43][^44]
  - Use Convex queries for owner dashboards of GMV by day, product performance, etc.

### Discount-code management, roles, CSV import

- Discount management UI:
  - Create / edit codes with constraints (date, maximum uses); display usage stats derived from `orders` and `discountCodes.usedCount`.
- Multi-admin roles:
  - Add a `shopAdmins` table or extend `shops` with `adminUserIds` array; check membership in all owner/admin mutations.
- CSV import:
  - Provide a simple upload to R2 or Convex storage of CSV, then an action reads and parses it to batch-create products/variants.

## Order tracking & fulfillment (customer ↔ shop)

This is the missing half of physical-order commerce: once an order is paid, the customer needs to see where it is, and the owner needs a fast way to dispatch it and push updates. The design targets Southeast-Asian logistics specifically, where deliveries split into a few very different shapes:

- **On-demand** (GrabExpress, Lalamove, Lineman; Ahamove in VN) — a driver is dispatched per order; real-time tracking lives inside the provider's own app, usually with a **shareable tracking link** and a **proof-of-delivery photo**. You generally cannot embed their live map, so you surface their link. **[verified]**
- **Courier / parcel** (Flash, J&T, Kerry, Ninja Van, Thailand Post; GHN, GHTK, Viettel Post in VN) — tracking-number based, each with a public tracking page, so a URL **template** turns a number into a link. **[verified]**
- **Self-pickup** — customer collects in person; no carrier, but you want a pickup location, a `ready_for_pickup` status, and a collection code.
- **In-person handoff** — owner or their own rider delivers directly; status updates are fully manual.
- **Digital** — no shipment row; fulfillment is the entitlement (see the lifecycle section).

### Two ways to attach tracking

The owner should never be forced to integrate a carrier API. Support both, cheapest-first:

1. **Paste a link (zero integration).** The owner copies the tracking URL straight from the provider — e.g. a Lalamove share link or a GrabExpress order link — and pastes it into the order. Stored in `shipments.trackingUrl`, shown to the customer as a "Track delivery" button. This covers every provider, including ones with no template.
2. **Pick a carrier + enter a number (templated).** The owner selects a preset from `deliveryProviders` (e.g. "Flash Express") and types the tracking number; the storefront builds the URL from `trackingUrlTemplate` by substituting `{tracking}`. Nicer for the high-volume couriers, and lets you show a carrier logo.

Both can coexist on the same shop. If `trackingUrl` is present it wins; otherwise build it from the provider template + `trackingNumber`.

| Method | Examples (TH / VN) | Tracking model | Customer sees | Proof of delivery |
|---|---|---|---|---|
| On-demand | GrabExpress, Lalamove, Lineman / Ahamove | Paste share link (real-time in provider app) | "Track delivery" → provider link, driver + ETA | Photo (provider-supplied) |
| Courier | Flash, J&T, Kerry, Ninja Van, Thailand Post / GHN, GHTK, Viettel Post | Carrier preset + tracking number → templated URL | "Track parcel" → carrier page, status feed | Carrier status = delivered |
| Self-pickup | — | No carrier | Pickup address + collection code + ready status | Owner marks collected |
| In-person | Own rider / hand delivery | Manual status only | Status feed + ETA | Owner marks delivered (optional photo) |
| Digital | — | No shipment | Entitlement / download in-app | Download grant |

### Customer-facing tracking screen

The order-detail screen subscribes to one reactive query that joins the order, its shipment(s), and the `shipmentEvents` timeline:

```ts
// convex/tracking.ts
export const getOrderTracking = query({
  args: { orderId: v.id("orders"), userId: v.id("users") },
  handler: async (ctx, { orderId, userId }) => {
    const order = await ctx.db.get(orderId);
    if (!order || order.userId !== userId) return null; // ownership guard

    const shipments = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .collect();

    const events = await ctx.db
      .query("shipmentEvents")
      .withIndex("by_order_createdAt", (q) => q.eq("orderId", orderId))
      .order("desc")
      .collect();

    return { order, shipments, events };
  },
});
```

Because it's a Convex `useQuery`, the timeline updates live the moment the owner posts an event — no polling. The screen renders:

- a **status stepper** (Paid → Preparing → Dispatched → Out for delivery → Delivered) driven by the latest shipment status,
- the **"Track delivery" button**, which opens `trackingUrl` via `WebApp.openLink(url)` so it leaves the WebView cleanly,
- **driver / courier details** when present (name, masked phone, carrier),
- **estimated delivery**, and once delivered, the **proof-of-delivery photo**,
- a reverse-chronological **event feed** with timestamps and any owner notes.

For pickup orders, swap the track button for the pickup address and the collection code.

### Owner dispatch workflow

The dashboard gets a **fulfillment queue**: paid physical orders not yet delivered, oldest-first. For each order the owner can, in one action, choose a delivery method (and provider/carrier), paste a tracking link or enter a number, optionally add driver details + ETA + a note, and set the shipment status. Each save runs a mutation that (a) upserts the `shipments` row, (b) appends a `shipmentEvents` row, (c) advances `orders.status` if warranted, and (d) enqueues a customer notification via the outbox. Later updates ("out for delivery", "delivered" + proof photo) are one-tap status bumps that each append an event and notify.

```ts
// convex/fulfillment.ts
export const updateShipment = mutation({
  args: {
    orderId: v.id("orders"),
    patch: v.object({
      deliveryMethod: v.optional(v.string()),
      providerId: v.optional(v.id("deliveryProviders")),
      carrierName: v.optional(v.string()),
      trackingNumber: v.optional(v.string()),
      trackingUrl: v.optional(v.string()),
      driverName: v.optional(v.string()),
      driverPhone: v.optional(v.string()),
      estimatedDeliveryAt: v.optional(v.number()),
      proofOfDeliveryUrl: v.optional(v.string()),
      status: v.string(),
      message: v.optional(v.string()), // customer-visible event label
    }),
    actorUserId: v.id("users"),
  },
  handler: async (ctx, { orderId, patch, actorUserId }) => {
    // TODO: assert actor owns/administers the order's shop.
    const order = await ctx.db.get(orderId);
    if (!order) throw new Error("Order not found");

    let shipment = await ctx.db
      .query("shipments")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .first();

    const now = Date.now();
    const builtUrl = buildTrackingUrl(ctx, patch); // template substitution if needed

    if (!shipment) {
      const id = await ctx.db.insert("shipments", {
        orderId,
        shopId: order.shopId,
        deliveryMethod: (patch.deliveryMethod as any) ?? "courier",
        providerId: patch.providerId,
        carrierName: patch.carrierName,
        trackingNumber: patch.trackingNumber,
        trackingUrl: builtUrl ?? patch.trackingUrl,
        driverName: patch.driverName,
        driverPhone: patch.driverPhone,
        estimatedDeliveryAt: patch.estimatedDeliveryAt,
        proofOfDeliveryUrl: patch.proofOfDeliveryUrl,
        status: patch.status as any,
        shippedAt: patch.status === "dispatched" ? now : undefined,
        deliveredAt: patch.status === "delivered" ? now : undefined,
        createdAt: now,
        updatedAt: now,
      });
      shipment = await ctx.db.get(id);
    } else {
      // Enforce the shipment state machine before patching (reject illegal jumps).
      assertValidShipmentTransition(shipment.status, patch.status);
      await ctx.db.patch(shipment._id, {
        ...patch,
        deliveryMethod: (patch.deliveryMethod as any) ?? shipment.deliveryMethod,
        trackingUrl: builtUrl ?? patch.trackingUrl ?? shipment.trackingUrl,
        status: patch.status as any,
        shippedAt: patch.status === "dispatched" ? (shipment.shippedAt ?? now) : shipment.shippedAt,
        deliveredAt: patch.status === "delivered" ? now : shipment.deliveredAt,
        updatedAt: now,
      });
    }

    // Append-only timeline event (drives the customer's live feed).
    await ctx.db.insert("shipmentEvents", {
      shipmentId: shipment!._id,
      orderId,
      status: patch.status,
      message: patch.message,
      source: "owner",
      createdByUserId: actorUserId,
      createdAt: now,
    });

    // Coarse order status follows shipment milestones (aggregated across shipments).
    const orderStatus = await deriveOrderStatus(ctx, orderId, order.status);
    if (orderStatus && orderStatus !== order.status) {
      await ctx.db.patch(orderId, { status: orderStatus, updatedAt: now });
    }

    // Reliable customer DM via outbox (NOT fire-and-forget scheduler).
    await ctx.db.insert("notificationsOutbox", {
      userId: order.userId,
      kind: "shipment_update",
      payload: { orderId, status: patch.status, trackingUrl: shipment!.trackingUrl },
      status: "pending",
      attempts: 0,
      createdAt: now,
    });

    await ctx.db.insert("auditLog", {
      actorUserId,
      shopId: order.shopId,
      action: "shipment_update",
      entity: "shipments",
      entityId: shipment!._id,
      meta: { status: patch.status },
      createdAt: now,
    });
  },
});
```

`buildTrackingUrl` reads the provider's `trackingUrlTemplate` and substitutes `{tracking}` when the owner used the carrier-preset path; if they pasted a `trackingUrl` directly, it returns that untouched.

### Order ↔ shipment status mapping

Keep `orders.status` coarse (it drives the customer's top-level stepper and analytics) and let `shipments.status` + `shipmentEvents` carry the granular detail. The owner only ever sets shipment status; the order status is **derived**:

| Shipment status | Derived order status | Notes |
|---|---|---|
| `pending` / `ready_for_pickup` | `processing` | Paid, being prepared |
| `dispatched` / `in_transit` / `out_for_delivery` | `shipped` | **Any** shipment dispatched ⇒ order `shipped` |
| `delivered` (**all** shipments) | `completed` | **All** delivered ⇒ complete |
| `failed` | `processing` | Stays in-progress for retry |
| `returned` | `refunded` | After RMA + refund |
| `cancelled` | `cancelled` / `refunded` | Pre- vs post-payment dependent |

Enforce the shipment machine too (`pending → dispatched → in_transit → out_for_delivery → delivered`, with `failed` / `returned` / `cancelled` as side exits); reject illegal jumps in `assertValidShipmentTransition`.

### Fulfillment & tracking sequence

```mermaid
sequenceDiagram
  participant O as Owner (Dashboard)
  participant CV as Convex
  participant DB as Convex DB
  participant OB as Outbox cron
  participant B as Bot
  participant C as Customer (Mini App)

  O->>CV: updateShipment(orderId, status="dispatched", trackingUrl)
  CV->>DB: upsert shipment + append shipmentEvent
  CV->>DB: derive + patch order.status -> "shipped"
  CV->>DB: enqueue notificationsOutbox(shipment_update)
  C->>DB: useQuery getOrderTracking (live) -> stepper + timeline update
  OB->>DB: claim pending notification
  OB->>B: sendMessage("Out for delivery — track: <link>")
  B->>C: Bot DM with tracking link
  O->>CV: updateShipment(status="delivered", proofOfDeliveryUrl)
  CV->>DB: append event + derive order.status -> "completed"
  C->>DB: live timeline shows "Delivered" + photo
```

## Full commerce lifecycle & gap analysis

The original brief nails the spine — auth, catalog, cart, payments, basic orders. This section walks the complete journey end-to-end and fills the gaps a real shop hits in production. Treat the schema blocks here as droppable additions to `convex/schema.ts`.

### End-to-end journey

| Stage | Customer experience | Owner / back-office | Status |
|---|---|---|---|
| Discover | Browse, search, collections | Catalog, featured | ✅ Covered |
| Product detail | Variants, images, reviews | Product CRUD, R2 images | ✅ Covered (reviews gated to buyers) |
| Cart | Live totals, discounts | — | ✅ Covered |
| Checkout | Address, delivery method, **fee**, summary | Shipping rates, tax | ⚠️ Fees/tax added (gap #2, #6) |
| Reserve stock | Hold prevents oversell | — | ➕ Added (gap #1) |
| Pay | Stars / Stripe / TON | Idempotent capture | ✅ Covered |
| Confirm | Order #, receipt, DM | Outbox notification | ➕ Order #/receipt/outbox added (#4, #6, #10) |
| Fulfill & track | Status stepper + timeline + link | Dispatch queue, add tracking | ➕ Added (tracking section) |
| Deliver | Proof of delivery, "Delivered" | One-tap status + photo | ➕ Added |
| Post-purchase | Review, reorder, **support** | Respond to support | ⚠️ Support added (gap #5) |
| Returns / refund | Cancel or RMA → refund | Approve RMA, refund rail | ⚠️ Modeled (gaps #8, #9) |
| Settlement | — | Payout reconciliation per rail | ➕ Added (gap #7) |

### Gaps and what to add

**1. Inventory reservations (anti-oversell).** Today inventory is decremented only on `successful_payment`, so two users can both clear checkout for the last unit and one gets oversold. Add a short-lived hold created at checkout and released on payment, cancel, or expiry.

```ts
inventoryReservations: defineTable({
  variantId: v.id("productVariants"),
  orderId: v.id("orders"),
  quantity: v.number(),
  status: v.union(v.literal("held"), v.literal("committed"), v.literal("released")),
  expiresAt: v.number(),     // e.g. now + 15 min
  createdAt: v.number(),
}).index("by_variant_status", ["variantId", "status"])
  .index("by_expiry", ["status", "expiresAt"]),
```

Available-to-sell = `variant.inventory − sum(held reservations)`. A cron over `by_expiry` releases stale holds; payment **commits** the hold (don't re-decrement).

**2. Delivery fees, zones, and free-shipping thresholds.** `orders.shippingMinor` exists but nothing computes it. Add per-shop rates so checkout can price delivery before payment.

```ts
shippingRates: defineTable({
  shopId: v.id("shops"),
  name: v.string(),               // "Bangkok metro", "Upcountry", "Pickup"
  method: v.string(),             // mirrors shipments.deliveryMethod
  matchCountry: v.optional(v.string()),
  matchPostalPrefixes: v.optional(v.array(v.string())),
  flatFeeMinor: v.number(),
  freeOverMinor: v.optional(v.number()), // waive fee above this subtotal
  isActive: v.boolean(),
  createdAt: v.number(),
}).index("by_shop", ["shopId"]),
```

Checkout picks the matching rate from the shipping address; pickup rates are ฿0. This also feeds the delivery-method choice on the tracking side.

**3. Secure digital entitlements.** The brief says "send a download link" but models no grant, so links can't be expired, scoped, or revoked after refund — which Telegram explicitly discourages. **[verified]** Issue an entitlement on payment and check it at download time.

```ts
entitlements: defineTable({
  orderId: v.id("orders"),
  userId: v.id("users"),
  productId: v.id("products"),
  kind: v.union(v.literal("download"), v.literal("license"), v.literal("channel_access")),
  r2Key: v.optional(v.string()),     // file to grant
  licenseKey: v.optional(v.string()),
  maxDownloads: v.optional(v.number()),
  downloadCount: v.number(),
  status: v.union(v.literal("active"), v.literal("revoked")),
  expiresAt: v.optional(v.number()),
  createdAt: v.number(),
}).index("by_user", ["userId"]).index("by_order", ["orderId"]),
```

Downloads go through an httpAction that verifies the entitlement, increments `downloadCount`, and returns a short-lived presigned R2 URL. On refund, set `status: "revoked"` (and kick from any paid channel).

**4. Human-readable order numbers.** Orders only carry a Convex `_id`; customers and support need `#1042`. Add `orderNumber` (a per-shop sequence) to `orders` plus an index, generated in the order-creation mutation via a small per-shop counter doc. Surface it in DMs, the tracking screen, and `/paysupport`.

**5. Customer support / order messaging.** There's no way for a buyer to ask "where's my order?" beyond leaving. Minimum viable: a "Contact shop" button that deep-links the bot chat. Better: a lightweight per-order thread.

```ts
supportThreads: defineTable({
  orderId: v.optional(v.id("orders")),
  shopId: v.id("shops"),
  userId: v.id("users"),
  status: v.union(v.literal("open"), v.literal("closed")),
  lastMessageAt: v.number(),
  createdAt: v.number(),
}).index("by_shop_status", ["shopId", "status"]).index("by_user", ["userId"]),

supportMessages: defineTable({
  threadId: v.id("supportThreads"),
  senderUserId: v.id("users"),
  fromOwner: v.boolean(),
  body: v.string(),
  createdAt: v.number(),
}).index("by_thread_createdAt", ["threadId", "createdAt"]),
```

Owner replies from the dashboard; the customer gets a bot DM and sees it in-app (reactive). Wire `/paysupport` to open or surface a thread.

**6. Receipts & tax (Thailand context).** Customers expect a receipt; physical sales may need a 7% VAT line and, for VAT-registered businesses, a tax invoice carrying the buyer's details. Store tax on the order (`taxMinor`, `taxRatePct`, optional `taxInvoiceId`) and generate a branded PDF receipt into Convex File Storage (private) that the customer can re-download. Stars purchases also produce a Telegram receipt automatically, but your own receipt is what carries shop branding and tax.

**7. Payouts & settlement (how the owner actually gets paid).** Unaddressed today, and the part that surprises people:

- **Stars** settle to a Telegram balance, withdrawn to TON via **Fragment with a ~21-day hold**; mobile-acquired Stars carry a large effective fee (Apple/Google IAP cut, commonly modeled near a third). **[verified]** Show owners net-of-fee estimates, not gross Stars.
- **Stripe** pays out to a bank on Stripe's rolling, country-dependent schedule; the storefront just records `payments` and Stripe handles the payout.
- **TON** lands directly in the shop wallet — instant and self-custody, but volatile, and reconciliation is on you.

Add a `payouts` table to reconcile each rail's settlement against `payments`:

```ts
payouts: defineTable({
  shopId: v.id("shops"),
  rail: v.union(v.literal("stars"), v.literal("stripe"), v.literal("ton")),
  grossMinor: v.number(),
  feeMinor: v.number(),
  netMinor: v.number(),
  status: v.union(v.literal("pending"), v.literal("available"), v.literal("paid")),
  externalRef: v.optional(v.string()),
  availableAt: v.optional(v.number()), // e.g. Stars +21d
  createdAt: v.number(),
}).index("by_shop_rail", ["shopId", "rail"]),
```

**8. Customer-initiated cancellation.** Before dispatch, a buyer should be able to cancel (and auto-refund). Allowed while `orders.status ∈ {paid, processing}` and no shipment is `dispatched`. Cancel runs the rail's refund path, releases reservations, and writes audit. After dispatch it becomes a return (RMA).

**9. Partial / split shipments.** A multi-item order may ship in two boxes or via two methods. The schema already allows many `shipments` per order (good), but `deriveOrderStatus` must **aggregate**: order is `completed` only when **all** shipments are delivered, and `shipped` when **any** is dispatched.

**10. Notification reliability (outbox).** The brief sends important DMs via `scheduler.runAfter(0, …)`, but actions aren't auto-retried, so a transient Telegram/API blip silently drops an order confirmation. Move user-facing notifications to a transactional outbox drained by a cron with retries/backoff.

```ts
notificationsOutbox: defineTable({
  userId: v.id("users"),
  kind: v.string(),                 // "order_paid", "shipment_update", ...
  payload: v.any(),
  status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
  attempts: v.number(),
  lastError: v.optional(v.string()),
  nextAttemptAt: v.optional(v.number()),
  createdAt: v.number(),
}).index("by_status_nextAttempt", ["status", "nextAttemptAt"]),
```

A mutation enqueues inside the **same transaction** as the state change; a cron claims `pending` rows, calls the bot, and on failure increments `attempts` with backoff (give up + alert after N). Same exactly-once spirit as the payment idempotency already in the brief.

### Updated order state machine

Consolidated lifecycle including cancellation and returns:

```text
pending_payment ──► paid ──► processing ──► shipped ──► completed
       │             │           │             │
       │             ├─► cancelled (pre-dispatch, auto-refund)
       │             └─► refunded (post-payment)
       └─► (expired) ─► cancelled

shipped ──► (delivery failed) ──► processing  (retry)
        └─► returned ──► refunded

completed ──► return_requested ──► returned ──► refunded   (RMA window)
```

Implement as an explicit allowed-transition map checked in every order mutation; every transition writes `auditLog`.

## Growth, retention, and trust

### Abandoned-cart nudges via Convex scheduled functions

- Detection: run a cron job (e.g., every 30 minutes) via Convex scheduled functions to find carts where:
  - `status="active"`
  - `updatedAt` older than threshold (e.g., 1 hour)
  - not yet nudged.
- For each candidate, schedule an action to send a Telegram DM reminder via the bot.

#### Example scheduled function

```ts
// convex/cron.ts
import { internalMutation, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";

export const scanAbandonedCarts = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 60 * 60 * 1000; // 1h

    const carts = await ctx.db
      .query("carts")
      .withIndex("by_updatedAt", (q) => q.lt("updatedAt", cutoff))
      .collect();

    for (const cart of carts) {
      if (cart.status !== "active") continue;
      await ctx.scheduler.runAfter(0, internal.cron.nudgeCart, {
        cartId: cart._id,
      });
    }
  },
});

export const nudgeCart = internalAction({
  args: { cartId: v.id("carts") },
  handler: async (ctx, { cartId }) => {
    const cart = await ctx.db.get(cartId);
    if (!cart || cart.status !== "active") return;

    const user = await ctx.db.get(cart.userId);
    if (!user) return;

    const bot = telegram.useBot(ctx); // from convex-telegram
    await bot.api.sendMessage({
      chat_id: user.telegramId,
      text: "You left items in your cart. Ready to complete your order?",
    });
  },
});
```

Configure the cron in Convex dashboard’s Schedules UI to call `internal.cron.scanAbandonedCarts` periodically.[^33][^30]

### Wishlists, reviews, back-in-stock alerts, referrals

- Wishlists: store per-user product bookmarks and use them for personalized broadcasts and back-in-stock alerts.
- Reviews & ratings: gate review creation to paid orders to reduce spam; show aggregate ratings on product cards.
- Back-in-stock alerts: when `productVariants.inventory` crosses from 0 to >0, find users with wishlists / alerts and schedule bot DMs.
- Referrals: generate codes in `referralCodes` and track conversions via orders; reward both referrer and referee with internal credits or discounts.

### Order state machine, RMA, audit log and safety

- Use a strict finite state machine in Convex mutations to transition orders and shipments; reject invalid transitions (e.g., `shipped → pending_payment`).
- Returns/RMA:
  - Model RMA requests with a dedicated table (not shown above) referencing orders and items; admin dashboard tools to approve/deny.
  - For approved RMAs, create refund payment entries and corresponding ledger reversing debits.
- Audit log: append records for sensitive operations (refunds, manual status changes, price edits), including actor and metadata.
- Rate limiting: implement simple per-user request counters for expensive operations (e.g., `checkout.createOrder`) using `auditLog` or dedicated `rateLimits` table.
- Secret management: rely on Convex environment variables for bot token, R2 keys, Stripe secrets, TON API key, Sentry DSN, and PostHog keys; never commit them to repo.

## Open-source skeleton deliverable

### Repo structure

A suggested layout:

```text
root/
  app/
    layout.tsx
    page.tsx                # Mini App storefront entry
    owner/
      layout.tsx
      page.tsx              # Owner dashboard home
      products/
        page.tsx
      orders/
        page.tsx
      settings/
        page.tsx
    api/
      tma-auth/route.ts     # Proxy route calling Convex httpAction
  convex/
    schema.ts
    http.ts                 # HTTP router (webhooks, auth)
    auth.ts                 # tmaAuth httpAction
    carts.ts
    orders.ts
    payments.ts
    products.ts
    cron.ts
    media.ts
    telegram.ts
  public/
  styles/
    globals.css
  lib/
    tmaClient.ts            # @tma.js/@telegram-apps helpers
    convexClient.ts         # Convex client provider
    analytics.ts            # PostHog wiring
    sentry.client.config.ts
    sentry.server.config.ts
  .env.example
  README.md
```

### .env.example

```env
# Convex
CONVEX_SITE_URL="https://your-deployment.convex.site"
NEXT_PUBLIC_CONVEX_URL="https://your-deployment.convex.site"

# Telegram
TELEGRAM_BOT_TOKEN="123456:ABC-DEF..."
TELEGRAM_WEBHOOK_SECRET="random-long-secret"
TELEGRAM_BOT_USERNAME="your_bot"

# Cloudflare R2
R2_ACCOUNT_ID=""
R2_BUCKET=""
R2_ACCESS_KEY_ID=""
R2_SECRET_ACCESS_KEY=""

# Stripe (for physical goods)
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# TON
TONCENTER_API_KEY=""
TON_RECEIVE_ADDRESS=""  # main TON address

# Observability
NEXT_PUBLIC_POSTHOG_KEY="phc_..."
NEXT_PUBLIC_POSTHOG_HOST="https://app.posthog.com"
SENTRY_DSN="https://...@sentry.io/..."

# Security
OWNER_DASHBOARD_PASS_HASH=""  # bcrypt/argon hash
OWNER_TOTP_SECRET=""          # base32 TOTP secret
```

### README outline and setup runbook

- **Introduction**: Explain this is a Telegram Mini App storefront skeleton built on Next.js 15 + Convex, with Stars / Stripe / TON rails and R2 storage.
- **Prerequisites**:
  - Node.js, pnpm/npm, Vercel account, Convex account.
  - Telegram account; access to @BotFather, R2, Stripe, TON, PostHog, Sentry.
- **BotFather setup**:[^20][^21]
  - `/newbot` to create bot, get token.
  - In `Bot Settings → Configure Mini App`, set Mini App URL (development: your tunnel URL; production: Vercel domain).
  - Optionally set Menu Button to open the Mini App.
  - Register commands with @BotFather (e.g. `/start`, `/orders`, and the **required** `/paysupport` for Stars sellers).
- **Convex setup**:[^34]
  - `npx convex dev` to create Convex project and dev deployment (generates `convex/` folder and `_generated` files).
  - Set `NEXT_PUBLIC_CONVEX_URL` to dev deployment URL.
- **Local HTTPS tunneling**:
  - Use `ngrok` or `cloudflared` to expose Convex HTTP actions and/or Next.js routes to Telegram webhooks.
  - Configure webhook URL either directly in BotFather (`setwebhook`) or via `convex-telegram` `setupWebhook` action using the tunnel URL.[^38]
- **Payments configuration**:
  - Stars: ensure bot is eligible, enable Stars in BotFather, and test with `useTest: true` if using GramIO-like tooling.[^45][^11]
  - Stripe: create account, get `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, configure webhook endpoint to Convex httpAction.
  - TON: obtain API key from Toncenter or TonAPI, configure monitoring endpoint.
- **Deploying**:
  - Deploy Next.js app to Vercel; set env vars.
  - Deploy Convex (`npx convex deploy`), set env vars (bot token, R2, Stripe, TON, Sentry DSN, etc.).
  - Run `setupWebhook` once for Telegram.

### Minimal “hello store” milestone

- Flow:
  1. User opens Mini App from bot menu; initData validated via `tmaAuth`, user row upserted, Convex client connected.
  2. Storefront query lists a single hardcoded product from `products` table.
  3. User taps “Buy now”, adding 1 item to cart; MainButton becomes “Pay with Stars”.
  4. On MainButton click, Mini App calls `checkout.createDigitalOrder`, which creates order and requests `createInvoiceLink` for Stars.
  5. Mini App opens invoice; user pays via Stars.
  6. `successful_payment` webhook hits Convex; `payments.handleStarsSuccessful` marks order paid.
  7. A Convex action sends Telegram DM “Thanks, your order is confirmed.”

This vertical slice validates init/auth, Convex–Telegram wiring, Stars payments, and minimal order lifecycle.

## Observability: PostHog and Sentry

- **PostHog**:
  - Install `posthog-js` and wrap app in `PostHogProvider`; capture `$pageview` via a `PostHogPageView` component using `usePathname` and `useSearchParams` in Next.js 15.[^44][^43]
  - Proxy PostHog via Next.js rewrites (`/ingest` → PostHog) to avoid ad blockers and expose a single domain.[^46][^44]
  - Use custom events to track funnels and attribute behaviour back to Telegram users.
- **Sentry**:
  - Use `@sentry/nextjs` wizard to configure client and server configs for Next.js 15 App Router.[^19][^47]
  - Ensure source maps are uploaded CI/CD-side; set DSN in env.
  - Capture backend errors from Convex via logging hooks (e.g., log to PostHog or Sentry in actions when external APIs fail).

## Risks and open questions

- **Telegram Stars policy evolution**: Current docs and blog posts indicate Stars are exclusively for digital goods and services, with physical goods remaining on traditional provider rails; this may evolve, so always re-check Bot API docs and the official Stars page before production.[^10][^8][^9]
- **Mini App API and @telegram-apps/@tma.js versions**: The SDK ecosystem is moving fast (e.g., `@tma.js/sdk`, `@telegram-apps/sdk`, community React bindings); ensure you use the latest documented APIs and verify that MainButton/BackButton/haptics behaviour matches current Telegram WebApp API version.[^26][^25][^3]
- **Convex runtime constraints for image processing**: Sharp and other native modules can have compatibility issues in serverless/V8 environments; verify the latest Convex guidance on heavy CPU-bound work and consider offloading to workers if needed.[^42][^15]
- **TON infrastructure stability**: Toncenter vs TonAPI vs self-hosted node have different SLAs and limits; for production, confirm rate limits, webhook support, and long-term maintenance plans.[^39][^40]
- **Stripe within Mini App context**: Some mobile clients or in-app browsers may have quirks with 3D Secure flows in the Telegram webview; test across iOS/Android and consider opening Stripe Checkout via `WebApp.openLink` with `try_instant_view` or fallback to external browser as recommended by current WebApp docs.[^48]
- **Security of owner dashboard auth**: The passcode + TOTP pattern is acceptable for a skeleton but for real deployments, integrating a battle-tested auth provider (e.g., Clerk/Auth0) with Convex and Next.js is recommended; follow updated Convex Next.js auth guides.[^2][^34]

## Sources

1. Telegram Stars payments for digital goods and refunds – official Stars and Bot Payments docs.[^36]
2. Convex scheduled functions and guarantees.[^32]
3. Cloudflare R2 presigned URL docs and security guidelines.[^13]
4. Stars payment integration article (invoice link + `WebApp.openInvoice`).[^35]
5. Convex scheduled functions documentation.[^30]
6. R2 presigned URLs guidance and examples.[^49]
7. Stars Mini App digital store tutorial (video).[^50]
8. Convex schedules dashboard docs.[^33]
9. R2 AWS SDK JavaScript presigned URL example.[^51]
10. R2 upload objects and presigned URLs.[^16]
11–15. Additional R2 presigned examples and community guides.[^52][^53][^54][^55][^56]
16. GitHub gist and community examples for initData validation.[^57]
17. Convex httpActions docs.[^31]
18. Telegram Mini Apps / WebApp docs (initData and validation).[^1]
19. Community writeup integrating Stars with bots.[^58]
20. `@tma.js` init-data-node validation docs.[^29]
21. GramIO Stars payment guide (sendInvoice, pre_checkout_query, successful_payment).[^11]
22. Mini Apps handbook emphasising initData validation.[^59]
23. Stars guide (RU) including `refundStarPayment` usage.[^37]
24. Telegram Mini Apps init data validation docs.[^5]
25. Bot API TL schema for `updateBotPrecheckoutQuery` and XTR currency.[^12]
26–28. Third-party libraries for initData validation in PHP/Elixir and behaviour.[^60][^45][^6]
29. Telegram Bot API docs and BotFather.[^20]
30. 2026 commerce guide contrasting Stars vs card payments for digital vs physical.[^61]
31–33. SDK and React wrapper libraries for Mini Apps.[^62][^63]
34. Practical guide to selling on Telegram (Stars vs cards).[^64]
35–39. Telegram Mini Apps SDK docs/components and JS SDK.[^27][^25][^26][^28][^3]
40–42. WebApp SDK community implementations.[^65][^66][^67]
43. Telegram Mini Apps components docs.[^26]
44. Convex + R2 component video and tradeoff discussion.[^42]
45. Convex file uploading docs.[^17]
46–51. Convex Next.js integration (App Router), file storage, and quickstarts.[^68][^15][^7][^34][^2]
52. Convex StorageActionWriter interface (generateUploadUrl, getUrl).[^41]
53–58. Next.js + Convex ecosystem guides and auth integrations.[^69][^70][^71][^7]
59–62. PostHog Next.js integration and monitoring guides.[^18][^72][^46][^43]
63–72. Sentry Next.js configuration and tutorials.[^47][^73][^74][^19]
73. Sentry skill for AI coding assistants.[^75]
74. Convex Telegram component docs (convex-telegram).[^38]
75–83. Mini Apps / WebApp examples, BotFather configuration, web_app buttons, keyboard buttons, and best practices.[^76][^4][^23][^48][^24][^21]
84. Discussion on tracking web_app button clicks and inline keyboards.[^77]
85–86. TON payment acceptance and monitoring guides.[^40][^39]

---

## References

1. [Telegram Mini Apps](https://core.telegram.org/bots/webapps) - A string with raw data transferred to the Mini App, convenient for validating data. WARNING: Validat...

2. [Next.js | Convex Developer Hub](https://docs.convex.dev/client/nextjs/app-router/) - File-system based routing; Fast refresh in development; Font and image optimization. and more! This ...

3. [telegram-mini-apps-sdk - Skill - Smithery](https://smithery.ai/skills/Kaiukov/telegram-mini-apps-sdk) - Comprehensive manual for Telegram Mini Apps SDK. Use when developers need guidance on creating web a...

4. [Creating telegram web app and interacting with them](https://blog.mihailgok.ru/en/creating-telegram-web-apps/) - Instructions on how to create a web app bots inside Telegram messanger - with its own GUI and other ...

5. [Validating](https://docs.telegram-mini-apps.com/platform/init-data) - Documentation covering all aspects of Telegram platform - Telegram Mini Apps.

6. [telegram_miniapp_validation v0.1.0](https://hexdocs.pm/telegram_miniapp_validation/TelegramMiniappValidation.html)

7. [Build a Real-Time Full-Stack App with Convex and Next.js 15 - Noqta](https://noqta.tn/en/tutorials/convex-nextjs-realtime-fullstack-app-2026) - Learn how to build a real-time full-stack application using Convex and Next.js 15. This tutorial cov...

8. [Telegram Stars: Pay for Digital Goods and More](https://telegram.org/blog/telegram-stars) - Telegram Stars are compliant with Apple and Google's latest policies on sales of digital products .....

9. [Keyboard shortcuts](https://telegrambots.github.io/book/4/payments.html)

10. [Payments API - Telegram APIs](https://core.telegram.org/api/payments) - You can accept payments from Telegram users via Telegram Bots.

11. [Telegram Stars Payments Guide with GramIO](https://gramio.dev/guides/telegram-stars) - Complete guide to implementing Telegram Stars payments in your GramIO bot. Learn to handle digital g...

12. [updateBotPrecheckoutQuery - Telegram APIs](https://core.telegram.org/constructor/updateBotPrecheckoutQuery) - Telegram Stars are virtual items that allow users to purchase digital goods and services from bots a...

13. [Presigned URLs · Cloudflare R2 docs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) - Presigned URL example · X-Amz-Algorithm : Identifies the algorithm used to sign the URL. · X-Amz-Cre...

14. [Cloudflare R2 | Convex Components](https://www.convex.dev/components/cloudflare-r2) - Integrate Cloudflare R2 object storage with Convex to store and serve files with high performance an...

15. [File Storage | Convex Developer Hub](https://docs.convex.dev/file-storage/overview) - Store and serve files of any type

16. [Upload objects - R2 - Cloudflare Docs](https://developers.cloudflare.com/r2/objects/upload-objects/) - Upload objects to R2 using single-part or multipart uploads via the dashboard, Workers API, or S3 AP...

17. [Uploading and Storing Files | Convex Developer Hub](https://docs.convex.dev/file-storage/upload-files) - Upload files to Convex storage

18. [Next.js logs installation - Docs - PostHog](https://posthog.com/docs/logs/installation/nextjs) - 1. Install OpenTelemetry packages. Required. Terminal · 2. Get your project token. Required. You'll ...

19. [Manual Setup | Sentry for Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/) - For the fastest setup, we recommend using the wizard installer. This guide covers manual setup for N...

20. [Telegram Bot API](https://core.telegram.org/bots/api) - The Bot API is an HTTP-based interface created for developers keen on building bots for Telegram. To...

21. [revenkroz/telegram-web-app-bot-example - GitHub](https://github.com/revenkroz/telegram-web-app-bot-example) - Telegram Web Apps for Bots / Mini App Example. Example HTML-file that contains a plain-JS interactio...

22. [InlineKeyboardButton in telegram_bot_api::types - Rust - Docs.rs](https://docs.rs/telegram-bot-api/latest/telegram_bot_api/types/struct.InlineKeyboardButton.html) - This object represents one button of an inline keyboard. You must use exactly one of the optional fi...

23. [InlineKeyboardButton web_app · Issue #698 · go-telegram- ...](https://github.com/go-telegram-bot-api/telegram-bot-api/issues/698) - At InlineKeyboardButton, has field web_app, but here not have.

24. [keyboardButtonSimpleWebView - Telegram APIs](https://core.telegram.org/constructor/keyboardButtonSimpleWebView) - Button to open a bot mini app using messages.requestSimpleWebView, without sending user information ...

25. [index - @tma/sdk - JSR](https://jsr.io/@tma/sdk/doc) - The Telegram app may play the appropriate haptics based on style value passed. MainButtonProps) Cont...

26. [Components | Telegram Mini Apps](https://docs.telegram-mini-apps.com/packages/telegram-apps-sdk/components) - Documentation covering all aspects of Telegram platform - Telegram Mini Apps.

27. [Main Button | Telegram Mini Apps](https://docs.telegram-mini-apps.com/packages/telegram-apps-sdk/2-x/components/main-button) - Documentation covering all aspects of Telegram platform - Telegram Mini Apps.

28. [vue-telegram/README.md at main · deptyped/vue-telegram](https://github.com/deptyped/vue-telegram/blob/main/README.md) - Telegram integration for Vue. Contribute to deptyped/vue-telegram development by creating an account...

29. [Validating - Telegram Mini Apps](https://docs.telegram-mini-apps.com/packages/tma-js-init-data-node/validating) - Documentation covering all aspects of Telegram platform - Telegram Mini Apps.

30. [Scheduled Functions | Convex Developer Hub](https://docs.convex.dev/scheduling/scheduled-functions) - Schedule functions to run in the future

31. [HTTP Actions | Convex Developer Hub](https://docs.convex.dev/functions/http-actions) - Build HTTP APIs directly in Convex

32. [Scheduled functions & crons: Convex can do that](https://www.convex.dev/can-do/scheduled-functions-and-crons) - Configure functions to run periodically

33. [Schedules | Convex Developer Hub](https://docs.convex.dev/dashboard/deployments/schedules) - Monitor and manage scheduled functions and cron jobs in your deployment

34. [Next.js Quickstart | Convex Developer Hub](https://docs.convex.dev/quickstart/nextjs) - To get setup quickly with Convex and Next.js run npm create convex@latest or follow the guide below....

35. [Telegram Stars payment: Integration in Mini app | by Artur Tarverdyan](https://blog.octalabs.com/telegram-stars-payment-integration-in-mini-app-2f1d4d8098be) - Step 1: Create a bot and connect the Mini app to it. For more details check A Beginner's Guide to Te...

36. [Bot Payments API for Digital Goods and Services - Telegram APIs](https://core.telegram.org/bots/payments-stars) - The Telegram Bot API also allows you to easily and independently refund purchases that were made on ...

37. [Прием платежей через Telegram Stars в GramIO](https://gramio.dev/ru/guides/telegram-stars) - Полное руководство по реализации платежей через Telegram Stars в вашем боте на GramIO. Научитесь обр...

38. [Telegram Bot | Convex Components](https://www.convex.dev/components/convex-telegram) - convex-telegram adds a typed Telegram Bot API client and webhook handling to Convex, so you can send...

39. [Настройка приема платежей в TON - TRUETECH](https://truetech.dev/ru/blockchain-development/services/blockchain-infrastructure/ton-payment-acceptance-setup.html) - Настройка приёма платежей в TON (Toncoin) с TON Connect и автоматическим подтверждением.

40. [TON Payment Acceptance Setup — Создание сайтов, мобильных ...](https://truetech.dev/blockchain-development/services/blockchain-infrastructure/ton-payment-acceptance-setup.html) - TON (Toncoin) payment acceptance setup with TON Connect and automatic confirmation.

41. [Interface: StorageActionWriter | Convex Developer Hub](https://docs.convex.dev/api/interfaces/server.StorageActionWriter) - server.StorageActionWriter

42. [The best of both worlds! Convex AND Cloudflare R2](https://www.youtube.com/watch?v=KQVRDdmrIo4) - Want permanent, shareable YouTube thumbnails for your markdown docs? This video walks through how a ...

43. [Next.js - Docs - PostHog](https://posthog.com/docs/libraries/next-js) - PostHog makes it easy to get data about traffic and usage of your Next.js app. Integrating PostHog i...

44. [Integrating PostHog with NextJS - DEV Community](https://dev.to/tejasbhovad/integrating-posthog-with-nextjs-1dgh) - This blog encompasses how to add posthog analytics to NextJS 15 app router. Assuming you have setup ...

45. [Payment Telegram Stars · yagop node-telegram-bot-api](https://github.com/yagop/node-telegram-bot-api/discussions/1221) - Hello. I wanted to add payment with Telegram Stars, but I always get an error. How can I fix it? bot...

46. [Next.js rewrites reverse proxy - Docs - PostHog](https://posthog.com/docs/advanced/proxy/nextjs) - Rewrites route all PostHog traffic – events, session recordings, feature flag polls, and SDK assets ...

47. [Setup Sentry in Next.js | Error Logging and Monitoring Guide - Ali Onar](https://alitunacanonar.medium.com/error-logging-and-monitoring-guide-with-sentry-db78a4e60713) - Hello everyone! 🙌 I hope you are well. I wanted to share this topic with you because I found it very...

48. [Mini Apps on Telegram](https://core.telegram.org/api/bots/webapps) - Bots can offer users interactive HTML5 web apps to completely replace any website.

49. [How to Generate Presigned URLs for R2 When Using ...](https://ishan.page/blog/cloudflare-r2-workers-presigned/) - So you want to let users upload files directly to Cloudflare R2 from their browser? Great idea! Pres...

50. [Build a Telegram Mini App With Stars Payments (Full ... - YouTube](https://www.youtube.com/watch?v=XOLOW8qUSdw) - Building a Telegram Mini App digital store with multiple products · Implementing Telegram Stars paym...

51. [aws-sdk-js · Cloudflare R2 docs](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js/) - Generate presigned URLs ... You can also generate presigned links that can be used to share public r...

52. [Uploading Files to Cloudflare R2 with Pre-Signed URLs](https://ruanmartinelli.com/blog/cloudflare-r2-pre-signed-urls/) - In this article, you will learn how to upload files to an R2 bucket using pre-signed URLs. We will l...

53. [paschendale/r2-presigned-url - NPM](https://www.npmjs.com/package/@paschendale/r2-presigned-url) - R2 Presigned URL Generator. A lightweight, zero-dependency TypeScript library for generating presign...

54. [Building Cloudflare R2 Pre-signed URL Uploads with Hono - Liran Tal](https://lirantal.com/blog/cloudflare-r2-presigned-url-uploads-hono) - A comprehensive guide to implementing secure file uploads using Cloudflare R2 and Hono, including co...

55. [R2, CORS, Presigned Put Object URLs, and uploading directly from browser side JavaScript](https://gist.github.com/jeremywall/c87a7bcf423a6dab780d0fb0054c7e6d) - R2, CORS, Presigned Put Object URLs, and uploading directly from browser side JavaScript - readme.md

56. [RonStrauss/generate-presigned-r2-url](https://github.com/RonStrauss/generate-presigned-r2-url) - Contribute to RonStrauss/generate-presigned-r2-url development by creating an account on GitHub.

57. [Validate Init data of Telegram Mini-App | TypeScript & Python · GitHub](https://gist.github.com/Malith-Rukshan/da02bbf6e0219653c53ec9116cdd37f2) - Init data of Telegram Mini-App. Validates the data received from the Telegram web app, using the met...

58. [прикручиваем оплату Telegram Stars, систему промокодов и OpenAI](https://habr.com/ru/articles/969080/) - @ChatGPTTlgrmBot Привет, Хабр! В качестве пет-проекта для работы с API и базами данных решил написат...

59. [Telegram Mini Apps Creation Handbook - DEV Community](https://dev.to/simplr_sh/telegram-mini-apps-creation-handbook-58em) - initData validation is critical for security in production. Many tutorials skip this, but without va...

60. [vlsv/telegram-data-validator - Packagist.org](https://packagist.org/packages/vlsv/telegram-data-validator) - The Telegram Data Validator is a PHP library for validating the integrity of initData received from ...

61. [Telegram Stars बनाम कार्ड: किस प्रोडक्ट को कौन सा (2026)](https://adminhub.tools/hi/blog/telegram-stars-vs-card-payments/) - कब Telegram Stars लें और कब कार्ड — ऑडियंस, देश, प्रोडक्ट और कीमत के हिसाब से। साथ ही, एक ही चेकआउट ...

62. [@zakarliuka/react-telegram-web-tools - NPM](https://www.npmjs.com/package/@zakarliuka/react-telegram-web-tools) - A comprehensive React library providing components and hooks for building Telegram Mini Apps with ea...

63. [telegram-webapps-types-new - UNPKG](https://app.unpkg.com/telegram-webapps-types-new@1.2.2/files/dist/index.d.ts) - */ BackButton: BackButton; /** * An object for controlling the main button ... * The Telegram app ma...

64. [How to sell on Telegram in 2026 — a practical guide](https://adminhub.tools/blog/how-to-sell-on-telegram/) - Selling on Telegram in 2026 — products, subscriptions, paywall posts, donations, services. Stars for...

65. [RAprogramm/telegram-webapp-sdk - GitHub](https://github.com/RAprogramm/telegram-webapp-sdk) - Haptic feedback Device storage. Biometric authentication helpers, viewport metrics, and theme utilit...

66. [Rust вместо React: как я написал Telegram WebApp SDK ...](https://myseldon.com/ru/news/index/336759235) - Telegram WebApp SDK на Rust: как я полюбил фронтенд Предисловие Это моя первая статья на Хабре. На п...

67. [TelegramWebAppImpl class - telegram_web_app library - Dart API](https://pub.dev/documentation/new_telegram_web_app/latest/telegram_web_app/TelegramWebAppImpl-class.html) - API docs for the TelegramWebAppImpl class from the telegram_web_app library, for the Dart programmin...

68. [The Definitive Guide to Correctly Initializing Convex in Your Next.js ...](https://www.schemets.com/blog/convex-nextjs-initialization-guide-app-router) - A step-by-step walkthrough for setting up a robust, real-time Convex backend with the Next.js App Ro...

69. [Integrate Convex with Pinecone - Production Boilerplate - StackNab.io](https://www.stacknab.io/integrate/convex-with-pinecone) - The complete guide to connecting Convex and Pinecone in Next.js 15.

70. [Setup - Better Convex](https://www.better-convex.com/docs/nextjs/setup) - Set up better-convex with Better Auth for Next.js App Router.

71. [How to Use Next.js with TypeScript - Convex](https://www.convex.dev/typescript/ecosystems-integrations/frameworks/nextjs-typescript) - Learn how to build type-safe full-stack applications with Next.js and TypeScript, covering Server Co...

72. [How to set up Next.js monitoring - PostHog](https://posthog.com/tutorials/nextjs-monitoring) - Monitoring a Next.js app for performance regressions, loading speed, and errors helps you be confide...

73. [How to Integrate Sentry into a Next.js Project for Error Monitoring ...](https://shinagawa-web.com/en/blogs/nextjs-sentry-tutorial) - A complete guide to introducing Sentry into your Next.js application! From Sentry’s basic features a...

74. [How to Set Up Error Tracking with Sentry in a Next.js Application](https://www.boxsoftware.net/how-to-set-up-error-tracking-with-sentry-in-a-next-js-application/) - Why You Need Sentry in Your Next.js Application Production bugs are inevitable. The difference betwe...

75. [sentry-for-ai/skills/sentry-nextjs-sdk/SKILL.md at main](https://github.com/getsentry/sentry-for-ai/blob/main/skills/sentry-nextjs-sdk/SKILL.md) - Teach your AI coding assistant how to use Sentry - setup, debugging, alerts, and more - getsentry/se...

76. [Создание telegram web apps и взаимодействие с ними в ...](https://habr.com/ru/articles/666278/) - В обновлении Bot API 6.0 телеграм-боты получили много новых функций. Из них для разработчиков самая ...

77. [Button click tracking with WebAppInfo #3333 - GitHub](https://github.com/python-telegram-bot/python-telegram-bot/discussions/3333) - If you want to have a user object when opening the website, use an inline keyboard button instead. I...

