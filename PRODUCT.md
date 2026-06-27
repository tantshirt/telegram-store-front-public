# PRODUCT.md — what this storefront must do

> The correctness contract. [`AGENTS.md`](AGENTS.md) explains *how* the system is wired; this file states *what it must do and the rules it must never break*. When a capability and the code disagree, the code's tests are the live source of truth — but these constraints are non-negotiable invariants.

## Who it's for

Developers shipping a Telegram storefront for a **small merchant**, primarily in **Southeast Asia**. The deliverable is a **self-hosted open-source skeleton**, not a hosted SaaS. Every existing Telegram-commerce tutorial stops at "list a product and take a Star"; this fills the production gaps — anti-oversell, delivery tracking, entitlements, refunds, reliable notifications — so each builder doesn't rediscover them.

## What's built (v1 — the real shipped scope)

- **Buyer, digital:** browse → pay with **Stars** → instant, revocable access
- **Buyer, physical:** cart → anti-oversell reservation → **TON** checkout → live order tracking
- **Owner dashboard:** passcode + TOTP, catalog CRUD, dispatch/fulfillment, refunds, audit log + outbox retry
- **Correctness, test-proven:** exactly-once fulfillment, no oversell, validated `initData`, verified webhooks, transactional outbox

## Capabilities

The full lifecycle the skeleton is designed around. ✅ = wired in v1 · ◻️ = spec'd, not yet wired (check the code before claiming it exists).

| # | Capability | v1 |
|---|---|---|
| CAP-1 | Telegram-native authenticated entry (`initData` → session) | ✅ |
| CAP-2 | Catalog browse + product detail (active products, variants, images) | ✅ |
| CAP-3 | Live cart (reactive totals; discount codes) | ✅ cart · ◻️ discounts |
| CAP-4 | Physical checkout with priced delivery (address → fee) | ✅ |
| CAP-5 | Anti-oversell inventory reservation | ✅ |
| CAP-6 | Pay for digital goods with **Stars** (exactly-once) | ✅ |
| CAP-7 | Pay with **TON** (on-chain, matched by memo) | ✅ |
| CAP-8 | Pay physical with card via **Stripe** | ◻️ (`card` rail reserved in schema) |
| CAP-9 | Internal credit wallet (Stars top-up → spend) | ◻️ |
| CAP-10 | Order confirmation: gapless order number + receipt + reliable DM | ✅ |
| CAP-11 | Live customer order tracking (stepper, timeline, POD) | ✅ |
| CAP-12 | Owner dispatch & fulfillment queue | ✅ |
| CAP-13 | Secure revocable digital entitlements | ✅ |
| CAP-14 | Per-order customer support messaging | ◻️ (`/paysupport` handled) |
| CAP-15 | Cancellation, returns, refunds | ✅ refunds · ◻️ RMA flow |
| CAP-16 | Per-rail payout reconciliation (net, not gross) | ◻️ |
| CAP-17 | Owner dashboard (catalog/orders/media/discounts) | ✅ core · ◻️ discounts |
| CAP-18 | Growth & retention (abandoned cart, wishlist, referrals, reviews) | ◻️ |
| CAP-19 | Observability (PostHog funnels + Sentry errors) | ✅ optional |
| CAP-20 | OSS skeleton + hello-store end-to-end slice | ✅ |

## Invariants — rules the system must never break

These are policy/correctness constraints, not preferences. Breaking one is a bug.

- **Stars are digital-only.** Telegram Stars (XTR) may settle only digital goods/services — Apple/Google store policy. Physical goods use TON (or card, when wired).
- **No mixed-rail orders.** A basket mixing digital + physical must be split into separate orders. The cart enforces a single rail.
- **`initData` is validated server-side.** HMAC-SHA256 keyed by `sha256("WebAppData", botToken)`, with `auth_date` expiry + replay protection. The client is never trusted; `initDataUnsafe` is never used for security.
- **Fulfillment is idempotent and terminal-event-only.** Dedupe every payment by external charge/intent/tx id. Deliver goods only on the terminal success event (`successful_payment` / confirmed TON tx), **never** on `pre_checkout_query`. Answer `pre_checkout_query` within ~10s against already-loaded state.
- **`/paysupport` is mandatory** for any bot selling digital goods via Stars.
- **`invoice_payload` is ~1–128 bytes** — it carries a compact **signed** token (order id + nonce), verified server-side before the order id is trusted.
- **Inventory cannot oversell.** availability = stock − active holds; payment **commits** the hold (no second decrement); stale holds release on a timer.
- **Notifications go through a transactional outbox** drained by a cron with retry — never fire-and-forget (Convex actions aren't auto-retried).
- **Order status is derived, not set.** `orders.status` is coarse and aggregated across shipments (any dispatched ⇒ `shipped`; all delivered ⇒ `completed`). Owners set only shipment status; an allowed-transition map rejects illegal jumps; every transition is audited.
- **Stars economics are surfaced net.** Stars settle to TON via Fragment with a ~21-day hold and a large mobile-IAP fee (~⅓). Owner-facing figures show **net**, never gross.
- **Reviews are buyer-gated.** Only a verified buyer of a product may review it.
- **Secrets via environment only.** Bot token, TON, Stripe, Sentry/PostHog keys live in env (Convex env for server secrets), never in the repo.

## Non-goals (deliberately out of scope)

- No deep carrier-API integration — tracking is a pasted link or templated URL, no live carrier map / webhook ingestion.
- No production owner-auth provider — passcode + TOTP is the skeleton; integrating an IdP (Clerk/Auth0) is the adopter's job.
- No mixed digital + physical order (split orders).
- No user-facing credit cash-out — credits are spend-only; the seller withdraws via Fragment.
- No hosted multi-tenant SaaS — this is a self-hosted skeleton.
- No full-text/relevance search — simple lowercased substring matching only.

## Success signal

A fresh clone runs the **hello-store slice** end-to-end: open the Mini App → `initData` validated → one product listed → paid with Stars → recorded as an order → confirmed by a bot DM. Beyond that, the full lifecycle is demonstrable: a physical order reserves a unit, pays via TON, dispatches with a tracking link, is tracked live to delivered+proof, refunds on request — with **no oversell and no double-charge under webhook retries**.

## Resolved design decisions

The original spec left these open; the shipped code commits to:

- **Identity:** opaque server **session token** (~60 min TTL) in an HttpOnly cookie — not stateless-per-request. (`sessions` table, `auth.ts`.)
- **TON matching:** single shared receiving address + **unique per-order memo**. (`paymentMemo`, `by_payment_memo`.)
- **Rate limiting:** a **dedicated** `rateLimits` table, not reused audit counters.
- **Tax:** a labeled **VAT line** on the receipt only — no buyer tax-id capture in v1.
- **Tenancy:** **single shop per deployment** in v1 (schema reserves room for more).
