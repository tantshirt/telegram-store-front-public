# Slice 1: The Proof Path — Implementation Plan

> Fresh `git clone` → real Telegram Stars payment on the seeded Hello-Store. **This slice IS the SM-1 metric (≤30 min).**

**Scenario:** 01 Devin's Store Before Lunch (+ traverses 02.1 storefront, 02.2 product detail)
**Pages:** 1.1 dev-setup-and-seed · 1.2 first-run-storefront · 1.3 first-stars-payment · 1.4 payment-confirmed-proof
**FRs realized:** FR-1, FR-2, FR-3 (read-only subset), FR-8, FR-10, FR-11, FR-12, FR-19, FR-21
**NFRs:** NFR-1 (exactly-once), NFR-3 (auth integrity), NFR-4 (notif reliability), NFR-6 (mobile WebView), NFR-7 (secrets), NFR-9 (≤30-min DX), NFR-10 (webhook auth), NFR-11 (money-moving reliability)
**Branch:** `feature/slice-01-proof-path`
**Depends on:** Slice 0 (foundation) complete.

---

## Architecture decisions to resolve in this slice
1. **Identity/session model** — ✅ **Resolved (drafted): opaque server session token, ~60 min TTL**, stored in `sessions` table, carried as an HttpOnly cookie set by the Next proxy. Simpler than JWT, no signing-key infra, fully revocable; replay/auth_date enforced at mint. (Reversible — swap to stateless JWT later if statelessness is needed.)
2. **Order-number atomicity** — gapless per-Shop sequential counter under concurrency. *Recommendation: a dedicated `counters` doc per Shop incremented inside the paying mutation (Convex mutation = transactional), not a `max()+1` scan.*
3. **Stars/IAP policy** — re-verify current Apple/Google Stars-for-digital rule before locking FR-8 behavior.

---

## Work items (inventory)

### A. Backend — Convex
| # | Item | Size | FR |
|---|------|------|-----|
| A1 | `schema.ts`: Shop, Product, Variant, Order, Payment, Notification, Grant, Counter (+ indexes) | M | data-model |
| A2 | `auth.ts` httpAction `tma/auth`: validate `initData` (HMAC `WebAppData`+botToken, auth_date max-age, replay by `query_id`), upsert user, mint session | M | FR-1, NFR-3 |
| A3 | `products.ts` queries: `listActive`, `getProduct` (variants + availability) | S | FR-2, FR-3 |
| A4 | `payments.ts` mutation `createStarsInvoice`: snapshot price+currency(XTR), build signed payload (orderId+nonce, 1–128b), create order `pending_payment` | M | FR-8 |
| A5 | `http.ts` Telegram webhook route: verify secret-token; answer pre-checkout within ~10s; on `successful_payment` → `fulfillStars` | M | FR-8, NFR-10 |
| A6 | `payments.ts` mutation `fulfillStars`: idempotency `stars:<charge_id>`; order-level paid guard (auto-refund 2nd distinct charge); verify amount/currency vs snapshot; set paid; assign order number (A1 counter); enqueue confirmation — **single transactional mutation** | L | FR-10, FR-11, NFR-1, NFR-11 |
| A7 | `cron.ts` outbox drain: send queued Telegram DMs with exponential backoff; mark `failed` after 5; (failures surfaced to owner in Slice 2) | M | FR-19, NFR-4 |
| A8 | `telegram.ts`: typed Bot API client wiring (`convex-telegram`) — invoice + sendMessage | S | FR-8, FR-19 |

### B. Frontend — Next.js / Mini App
| # | Item | Size | Page |
|---|------|------|------|
| B1 | `AppShell` integration on Mini App routes (theme + safe-area + session) | S | all (1.2+) |
| B2 | Storefront route: `ProductGrid`/`ProductCard`, reactive `listActive` | S | 1.2 / 2.1 |
| B3 | Product detail route: `ImageCarousel`, `VariantSelector` (live availability), `PriceTag` | M | 1.3 / 2.2 |
| B4 | `MainButtonProxy` → "Pay with Stars": calls `createStarsInvoice`, `openInvoice`, handles result | M | 1.3 |
| B5 | Confirmation route: `OrderSummary` (order #, receipt), DM-sent badge | S | 1.4 / 2.4 |
| B6 | Auth bootstrap: `lib/tmaClient` reads `initDataRaw`, calls `tma/auth`, holds session | M | all |

### C. DX / setup (FR-21)
| # | Item | Size |
|---|------|------|
| C1 | `.env.example` tiered (minimal = bot token + Convex URL; optional = Stripe/R2/PostHog/Sentry) + fail-fast loader | S |
| C2 | `seed:hello-store` script: 1 Shop + ≥1 digital Product, order counter seeded so first order = #1001 | S |
| C3 | README quick-start + troubleshooting (bad token / stale clock / rotated tunnel) | S |

---

## Implementation order (dependency-safe)
1. A1 schema → 2. A2 auth + B6/B1 auth bootstrap → 3. A3 + B2 storefront → 4. B3 product detail → 5. A4 + B4 invoice → 6. A5 webhook → 7. **A6 fulfillment (the correctness core)** → 8. A7 outbox + A8 bot client → 9. B5 confirmation → 10. C1–C3 DX/seed → 11. end-to-end SM-1 dry run.

---

## Acceptance Criteria (definition of done)

### Auth (FR-1 / NFR-3)
- [ ] `initData` validated with HMAC-SHA256 keyed by `HMAC_SHA256("WebAppData", botToken)`; invalid hash → rejected, no session
- [ ] `auth_date` older than max age (default 24h) → rejected as stale
- [ ] Replayed `initData` (same `query_id`) → rejected after first use
- [ ] `initDataUnsafe` never trusted; session established on success

### Catalog (FR-2 / FR-3)
- [ ] Only `isActive=true` products listed; price in Shop currency; reactive (no refresh)
- [ ] Product detail shows variants with availability = inventory − active reservations; zero-availability not purchasable

### Stars checkout & exactly-once (FR-8 / FR-10 / NFR-1 / NFR-10 / NFR-11)
- [ ] Stars invoice created with signed payload (1–128 b), verified server-side before trust
- [ ] Order snapshots Stars price + currency (XTR) at creation
- [ ] Inbound Telegram webhook rejected unless secret-token matches
- [ ] Pre-checkout query answered within ~10s against loaded state
- [ ] Order fulfilled **only** on `successful_payment` (never pre-checkout)
- [ ] Duplicate `successful_payment` (same charge) → no-op: one paid order, one inventory effect, one DM
- [ ] Second *distinct* successful charge on an already-paid order → rejected + auto-refunded
- [ ] Fulfillment verifies paid amount + currency match snapshot before marking paid
- [ ] Paid-state, Payment record, and notification enqueue happen in one transactional mutation

### Order finalize & notify (FR-11 / FR-12 / FR-19 / NFR-4)
- [ ] Order number sequential per Shop, **gapless under concurrent checkouts**, starts at #1001 on seed
- [ ] Confirmation enqueued to the outbox **inside** the paying mutation (not fire-and-forget)
- [ ] Outbox drained with exponential backoff; row marked `failed` after 5 attempts
- [ ] Transient Telegram API failure does not lose the notification
- [ ] Receipt shows line items, total, order number

### DX / fresh-clone (FR-21 / NFR-7 / NFR-9)
- [ ] `.env.example` enumerates every value with guidance; required vs optional marked
- [ ] App fails fast with a clear message if a required secret is missing
- [ ] Minimal secret set (bot token + Convex URL) is enough to reach a Stars payment; optional services degrade gracefully
- [ ] README covers BotFather, Convex, Next, cloudflared tunnel, seed; troubleshooting names common causes
- [ ] **SM-1 dry run:** a developer unfamiliar with the code reaches a paid Hello-Store Stars order + confirmation DM, no source edits, ≤30 min

### Guardrail (SM-C1)
- [ ] None of the above weakened to speed up setup (no disabled validation, no committed secrets, no relaxed idempotency)

---

## Testing notes
- Unit/integration on Convex mutations: idempotency (duplicate webhook), order-level paid guard, gapless counter under simulated concurrency. (These graduate into the Slice 5 SM-3 suite.)
- Manual: full BotFather → tunnel → seed → pay loop on a real device.

## Status
**Status:** 🚧 In progress — **auth vertical drafted** (A2 + identity model + B6 client helper). Unverified (no runtime here): awaits `bun install` + `bunx convex dev` to typecheck/run.
- ✅ A2 `convex/auth.ts` (`tma/auth` httpAction), `convex/initData.ts` (Web Crypto HMAC validation), `convex/http.ts` (route), `sessions` table in schema, `app/api/tma-auth/route.ts` (Next proxy + HttpOnly cookie), `lib/tma.ts#authenticate()` client helper.
- ⏳ Remaining: A1 (rest of schema is present), A3–A8 (catalog/invoice/webhook/fulfillment/outbox), B1–B5 (UI), C1–C3 (seed/README done; seed script pending). Wire `authenticate()` into AppShell on mount.
**Branch:** `feature/slice-01-proof-path` (create when starting the runtime build).

---

_WDS Phase 5 — first slice plan. Spec-driven, test-as-you-go. Build in an initialized repo with Telegram/Convex runtime access._
