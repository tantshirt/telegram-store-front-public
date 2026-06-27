# PRD Addendum — Telegram Store Front

*Companion to `prd.md`. Holds technical depth, options considered, and deferred-feature material that belongs downstream (architecture / solution design) rather than in the capability-level PRD. Sourced from `Telegram Mini App Storefront Lifecycle.md` and `_bmad-output/specs/spec-telegram-storefront/`.*

---

## A. Tech Stack (binding implementation detail — not PRD body)

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router) + React + Tailwind, on Vercel |
| Mini App bridge | Telegram WebApp API via `@telegram-apps/sdk` / `@tma.js/sdk`; `telegram-web-app.js` |
| Backend | Convex (DB + queries/mutations/actions/httpActions/scheduled functions) |
| Telegram integration | `convex-telegram` (typed Bot API client, webhook routing, secret verification) |
| `initData` validation | `@tma-js/init-data-node` (with max-age) |
| Digital payments | Telegram Stars via Bot Payments (`createInvoiceLink`/`sendInvoice` + `openInvoice`) |
| Card payments | Stripe hosted Checkout (PSP-hosted; the PRD says "Card / PSP" to stay vendor-neutral) |
| Crypto (deferred) | TON via Toncenter / TonAPI |
| Media | Cloudflare R2 (presigned S3 URLs) for product images; Convex File Storage for private assets |
| Image transforms | Cloudflare Images / R2 edge resizing preferred; `sharp` only in a `"use node"` action if unavoidable |
| Analytics | PostHog (`posthog-js`, proxied via Next rewrites) |
| Errors | Sentry (`@sentry/nextjs`) |
| Owner auth (skeleton) | passcode + TOTP → HTTP-only session/JWT |

**Convex function-category discipline (underpins NFRs):**
- **Queries** — read-only, reactive (catalog, cart, tracking, dashboards).
- **Mutations** — transactional; the *only* place tables change; exactly-once execution underpins idempotency (NFR-1).
- **Actions** — non-transactional side effects (Bot API, PSP, R2); **not auto-retried** → hence the Notification Outbox (NFR-4).
- **httpActions** — HTTP entry points (Telegram/PSP/TON webhooks, TMA auth, R2 presign); **no `ctx.db`** — must delegate to `ctx.runQuery`/`ctx.runMutation`. *(The lifecycle doc's v1 examples got this wrong; v2 corrected it — note for implementers.)*
- **Scheduled/crons** — reservation-expiry sweep, outbox drain, abandoned-cart (deferred), nightly inventory consistency.

**Env vars (config contract, FR-21/§9):** `CONVEX_SITE_URL`, `NEXT_PUBLIC_CONVEX_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TONCENTER_API_KEY`*, `TON_RECEIVE_ADDRESS`*, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `SENTRY_DSN`, `OWNER_DASHBOARD_PASS_HASH`, `OWNER_TOTP_SECRET`. *(\* TON vars only when the deferred TON Rail is enabled.)*

---

## B. Open Mechanism Decisions (for the architect — feed PRD Open Questions)

1. **Identity / session model (PRD Q2, FR-1).** Options: (a) stateless per-request `initData` validation (long auth headers, no server session); (b) session token minted after first validation; (c) hybrid short-lived Convex JWT with silent refresh. Trade-off: header size & per-request cost vs. session lifecycle complexity in the WebView.
2. **Order-number atomicity (PRD Q3, FR-11).** Per-Shop counter doc incremented inside the paying mutation; must be gapless under concurrency. Confirm the Convex counter pattern.
3. **Rate-limit mechanism (PRD Q4, NFR-8).** Reuse `auditLog` counters vs. a dedicated `rateLimits` table.
4. **Image processing.** `sharp` needs the Node runtime (`"use node"`, heavier cold start) vs. Cloudflare Images edge-resize (store one original, serve WebP/AVIF) vs. client-side downscale before upload. Edge-resize preferred.
5. **TON matching (deferred Rail).** (a) single shared address + per-order memo/comment, poller matches by amount+comment; (b) unique address per order (more robust, needs consolidation sweeps). Pick before re-introducing TON.

---

## C. Deferred-Feature Schemas (v2+ — captured so they aren't lost)

These tables/concepts exist in the source spec but are **out of v1 scope** (see PRD §6.2). Preserved for the v2 design:

- **`inventoryReservations`** — *(used in v1 for FR-9)* `variantId, orderId, status: held|committed|released, expiresAt`. Available-to-sell = `inventory − Σ held`.
- **`entitlements`** *(deferred — full version)* — `orderId, userId, kind: download|license|channel_access, r2Key?, maxDownloads, downloadCount, status: active|revoked, expiresAt?`. v1 ships a simple grant only (FR-13); this is the revocable version (revoke-on-refund, max-count, expiry).
- **`ledgerEntries` / `userBalances`** *(deferred)* — double-entry credit wallet for the internal-credit Rail. Out of v1.
- **`payouts`** *(deferred)* — `shopId, rail, grossMinor, feeMinor, netMinor, status: pending|available|paid, availableAt`. Stars settle to Telegram → Fragment (~21-day hold); show Owners **net-of-IAP-fee** (~⅓ on mobile), never gross. PSP on rolling schedule. TON instant/self-custody.
- **`supportThreads` / `supportMessages`** *(deferred)* — per-Order Buyer↔Owner messaging. v1 uses minimal `/paysupport` only.
- **`discountCodes`** *(deferred)* — `type: percent|fixed, maxUses, validFrom/validTo`.
- **`reviews` / `wishlists` / `referralCodes`** *(deferred)* — growth/retention cluster.
- **RMA / returns** *(deferred)* — return-reason capture, approval workflow, RMA window; v1 has Owner-initiated refunds only (FR-17).
- **`shippingRates`** *(partial in v1)* — v1 uses a flat per-zone Provider Pack rule (FR-7 assumption); the richer `matchCountry / matchPostalPrefixes / flatFeeMinor / freeOverMinor` table and multi-shipment fee allocation are a v2 concern.

---

## D. Payment-Rail Reference (mechanics behind FR-7, FR-8, FR-10)

**Stars (digital, FR-8):** `createInvoiceLink(currency=XTR)` → `openInvoice()` → answer `pre_checkout_query` ≤~10s against pre-loaded state → process `successful_payment` (carries `telegram_payment_charge_id`) idempotently. `invoice_payload` is 1–128 bytes → compact signed token `{t:"order", id, n:nonce}`, verified server-side. Refund via `refundStarPayment`. `/paysupport` mandatory.

**Card (physical, FR-7):** order `pending_payment` → PSP `createCheckoutSession` → hosted Checkout in Mini App → `payment_intent.succeeded` webhook finalizes idempotently. Card data never touches the Skeleton. Refund via PSP API.

**Idempotency (NFR-1, FR-10):** key = `<rail>:<externalId>` (`stars:<charge_id>`, `stripe:<payment_intent>`, future `ton:<tx_hash>`). In the paying mutation: look up by key; if already `succeeded`/`refunded`, exit early; else advance Payment + Order + inventory commit + outbox enqueue in one transaction. Convex mutations run exactly-once, absorbing webhook retries.

---

## E. Order ↔ Shipment Status Mapping (FR-16)

| Shipment status | Derived Order status |
|---|---|
| `pending` / `ready_for_pickup` | `processing` |
| `dispatched` / `in_transit` / `out_for_delivery` | `shipped` (any shipment dispatched) |
| `delivered` (all shipments) | `completed` |
| `failed` | `processing` |
| `returned` | `refunded` *(v2 RMA path)* |
| `cancelled` | `cancelled` / `refunded` |

Shipment machine: `pending → dispatched → in_transit → out_for_delivery → delivered`, with `failed`/`returned`/`cancelled` side exits. Illegal transitions are rejected and audited.

**Notes for v1:**
- A `returned` Shipment is a fulfillment state only — it does **not** move money. The refund is a separate, authorized, audited action (FR-17); Order → `refunded` follows the refund, not the return.
- `shipmentEvents.source` includes a `carrier_webhook` value reserved for a future carrier-integration version. **v1 sources are `owner` and `system` only** (resolves the spec's enum-vs-non-goal contradiction).

---

## F. Source-Doc Corrections Worth Carrying Forward

From the lifecycle doc's own v1→v2 revisions (so implementers don't repeat them):
- httpActions cannot touch `ctx.db` — delegate to `runQuery`/`runMutation`.
- Look up an Order by `_id` via `ctx.db.get(orderId)`, not a secondary index.
- Stars economics must be shown **net of fees**, never gross.
- Notifications must use the transactional Outbox, not `scheduler.runAfter(0, …)` (actions aren't auto-retried). The same compensation discipline now applies to money-moving calls (refunds / post-payment fulfillment) per NFR-11 — not just notifications.

---

## G. Open-Source Lifecycle Implementation Notes (supports PRD §9)

- **Dependency pinning:** lockfile-committed; security-critical packages (`@tma-js/init-data-node`, Telegram Bot SDK, Stripe SDK) pinned with a documented bump cadence and changelog review.
- **Migrations:** schema changes to live `orders`/`payments`/`inventoryReservations` ship reversible migrations; document a dry-run path against a copy before production apply.
- **`SECURITY.md` / `CONTRIBUTING.md` / `CHANGELOG.md`** are release artifacts; Provider Packs are the primary intended external contribution and need a documented authoring + review path.
- **Webhook authenticity (NFR-10):** verify Stripe signature (`STRIPE_WEBHOOK_SECRET`) and Telegram secret-token (`TELEGRAM_WEBHOOK_SECRET`) at the httpAction boundary before delegating to any mutation.
