# Development Roadmap & Handoff: Telegram Store Front

> The build plan that turns the design package (Phases 1–6) + the `_bmad-output/` SPEC into shipped code. Organized as **vertical slices** in priority order, each ending in something demonstrable.

**Created:** 2026-06-27
**Author:** Dre with Freya/Saga (WDS Phase 5 — Agentic Development)
**Headline target:** **SM-1 — fresh `git clone` → real Stars payment ≤ 30 min.** Slice 1 *is* this metric.
**Guardrail:** **SM-C1** — never trade correctness defaults (initData validation, idempotency, secret hygiene) for speed.

---

## Source-of-truth map (read before building)

| Concern | Document |
|---|---|
| Capabilities & contracts (FR-1…22, NFR-1…11) | `_bmad-output/.../prd.md` |
| Tech stack, repo layout, env vars, runbook | `_bmad-output/specs/spec-telegram-storefront/stack.md` |
| Data model | `_bmad-output/specs/spec-telegram-storefront/data-model.md` |
| Payment rails (Stars/Card) | `_bmad-output/specs/spec-telegram-storefront/payment-rails.md` |
| Delivery & tracking | `_bmad-output/specs/spec-telegram-storefront/delivery-and-tracking.md` |
| UX page specs (build-from) | `design-artifacts/C-UX-Scenarios/**` |
| Components & tokens | `design-artifacts/D-Design-System/**` |

**Rule:** PRD/SPEC own *what + correctness contracts*; page specs own *UI/copy/states*; design system owns *components/tokens*. If they ever conflict, PRD correctness contracts win.

---

## Tech baseline (from stack.md)

- **Frontend:** Next.js 15 (App Router) + React + Tailwind → Vercel
- **Backend:** Convex (queries/mutations/actions/httpActions/scheduled) — *mutations are the only place tables change*; this underpins idempotency + outbox
- **Mini App:** `@telegram-apps/sdk` + `telegram-web-app.js`; `@tma-js/init-data-node` for validation
- **Payments:** Telegram Stars (Bot Payments) for digital; Stripe hosted Checkout for physical
- **Media:** Cloudflare R2 (public images) + Convex File Storage (private)
- **Obs:** PostHog (proxied) + Sentry
- **Runtime (settled):** Node 20 LTS, pnpm, cloudflared tunnel (ngrok alt); macOS/Linux/WSL2

### Repo layout (target)
```
root/
  app/ (Next App Router)        owner/{page,products,orders,settings}  api/tma-auth/route.ts
  convex/ schema.ts http.ts auth.ts carts.ts orders.ts payments.ts products.ts cron.ts media.ts telegram.ts tracking.ts fulfillment.ts
  lib/{tmaClient,convexClient,analytics}.ts  lib/sentry.{client,server}.config.ts
  public/ styles/globals.css  .env.example  README.md
  components/  (the 19 from D-Design-System)
```

---

## Architecture decisions to resolve (parked from PRD §12 — resolve at the slice that needs them)

| Decision | Resolve before | Note |
|---|---|---|
| Identity/session model (stateless initData vs session token vs short-lived JWT) | **Slice 0/1** (auth) | Affects every authed call; pick once. Replay + auth_date enforced regardless. |
| Order-number atomicity (gapless per-Shop counter) | **Slice 1** (FR-11) | Concurrency-safe counter pattern in Convex. |
| Reservation-window mechanism (extend-on-open vs re-check-at-payment) | **Slice 3** (FR-9) | Must "cover the open payment window." |
| Rate-limit mechanism + thresholds (NFR-8) | **Slice 2/3** | Audit-counter vs dedicated table. |
| SEA tax-line semantics (line-only vs capture details) | **Slice 6** (Provider Pack) | Confirm v1 stays "line only." |
| Stars/IAP policy re-verify | **Slice 1** (before locking FR-8) | Re-check current Apple/Google rule. |

---

## Build slices (priority order)

> Each slice is a **vertical** (schema → backend → UI → test) that ends in something runnable. Sized S/M/L. "DoD" = definition of done.

### Slice 0 — Foundation & DX skeleton  ·  size: M  ·  enables SM-1/SM-2
**Goal:** `git clone` → app boots → README runbook works. No commerce yet.
- Repo init (git), pnpm workspace, Next 15 App Router, Tailwind + tokens from `design-tokens.md`
- Convex project + `schema.ts` skeleton (Shop, Product, Variant, Order, Payment, Shipment, Reservation, Notification, AuditLog, Grant) per `data-model.md`
- `AppShell` component: Telegram theme params + safe-area insets + Convex provider (NFR-6)
- `.env.example` with **tiered secrets** (minimal Hello-Store set called out) + fail-fast on missing required (NFR-7, FR-21)
- README quick-start (BotFather → Convex → Next → cloudflared tunnel → seed) + troubleshooting block
- **DoD:** fresh clone boots to an empty themed Mini App; missing-secret fails fast with a clear message.

### Slice 1 — The Proof Path (Hello-Store → real Stars payment)  ·  size: L  ·  **IS SM-1**
**Scenario 01 + traverses 02.1/02.2.** This is the headline. See `slice-01-proof-path.md` for full work items + acceptance criteria.
- Telegram-native auth: validate `initData` (HMAC, auth_date, replay) → session (FR-1, NFR-3) — *resolve identity model here*
- Catalog read: storefront grid + product detail (FR-2, FR-3) — minimum to reach checkout
- Stars checkout: invoice w/ signed payload → `successful_payment` webhook (secret-token verified) → **exactly-once** fulfillment, idempotency `stars:<charge_id>`, order-level paid guard (FR-8, FR-10, NFR-1, NFR-10, NFR-11)
- Order finalize: gapless per-Shop order number (FR-11) — *resolve counter pattern* — receipt (FR-12)
- Notification outbox: enqueue confirmation in the paying mutation, drained by retrying cron (FR-19, NFR-4)
- Hello-Store seed (`pnpm seed:hello-store`, ≥1 digital product, order start #1001) (FR-21)
- **DoD:** on a fresh clone, a developer reaches a paid Hello-Store Stars order with a confirmation DM, no source edits. **Run the SM-1 stopwatch.**

### Slice 2 — Owner surface MVP (auth + catalog)  ·  size: M
**Scenarios 05 + 04.1/04.2.**
- Owner auth: passcode + TOTP → session/JWT, rate-limited (FR-18, NFR-8) — *resolve rate-limit mechanism*
- Catalog CRUD: product list + editor (variants, price, type, images→R2) (FR-18, FR-3); active toggle reactive to storefront (FR-2)
- Audit log writes on every sensitive mutation (NFR-5)
- **DoD:** owner signs in, creates a product with variants + image, activates it, sees it live in the storefront; every edit audited.

### Slice 3 — Physical commerce (cart → reservation → card → fulfillment)  ·  size: L
**Scenarios 03 + 04.3/04.4/04.6.**
- Cart: single-rail enforcement, reactive totals (FR-5, FR-6)
- Reservation / anti-oversell: hold per line covering the payment window; fail-safe auto-refund if stock gone (FR-9, NFR-2) — *resolve reservation mechanism*
- Physical checkout: address (Provider-Pack validated) + delivery fee + Stripe hosted Checkout; webhook signature-verified; exactly-once (FR-7, FR-10, NFR-10)
- Owner dispatch: fulfillment queue (oldest first), attach tracking (paste/preset), advance shipment status; order status derived (FR-15, FR-16); illegal transitions rejected
- Live buyer tracking: stepper + timeline + POD photo, reactive (FR-14)
- Outbox + audit surfaces (4.6)
- **DoD:** concurrent last-unit checkout yields exactly one paid order; a physical order tracks Paid→Delivered; refund path works (next slice closes it).

### Slice 4 — Refunds & digital fulfillment depth  ·  size: M
**Scenarios 02.5/02.6, 04.5.**
- Owner-initiated refund on original rail; idempotent; transactional/compensated; net-of-fee display (FR-17, NFR-11, §10)
- Digital access grant: in-app presigned download + DM link; revoke-on-refund (FR-13) — *settled delivery decision*
- `/paysupport` minimal handler (FR-8)
- **DoD:** refund posts once, flips order to refunded, revokes digital grant, notifies buyer, audits; SM-3 refund cases pass.

### Slice 5 — Correctness test suite (SM-3)  ·  size: M  ·  the proof of the thesis
- Repeatable tests: concurrent last-unit checkout (0 oversell), duplicated webhooks (1 paid order), payment-after-reservation-expiry (auto-refund), two distinct charges on one order (order-level guard)
- **DoD:** **0 failures** across the SM-3 suite. This is the reason-to-adopt, made verifiable.

### Slice 6 — Provider Packs + OSS lifecycle  ·  size: M
- Provider Pack interface (currency, courier presets, tax rule, address validation); ship **2 packs** (generic + SEA) (FR-22) — *resolve SEA tax-line*
- Observability wiring (PostHog events, Sentry) (FR-20)
- OSS lifecycle: `SECURITY.md`, `CONTRIBUTING.md`, semver + migration notes, dependency pinning, MIT `LICENSE` (§9)
- **DoD:** switching packs changes currency/couriers/tax with no core edits; repo is contribution-ready.

---

## Critical-path dependency order

```
Slice 0 (foundation)
  └─> Slice 1 (proof path / SM-1)  ──────────────► demoable
        ├─> Slice 2 (owner auth+catalog)
        │     └─> Slice 3 (physical+fulfillment)
        │           └─> Slice 4 (refunds+digital depth)
        │                 └─> Slice 5 (SM-3 suite)
        └────────────────────────────────────────► Slice 6 (packs+lifecycle, parallelizable after S1)
```

Stop-and-demo after **Slice 1** (SM-1) and after **Slice 5** (SM-3) — the two headline metrics.

---

## Definition of "v1 done"
All of: SM-1 ≤30 min (S1) · SM-2 ≥90% fresh-clone success (S0/S1) · SM-3 0 failures (S5) · owner+buyer surfaces work (S2–S4) · 2 Provider Packs + OSS lifecycle (S6). Production-readiness §10.1 documented (owner IdP, live keys, hardening) as the adopter's responsibility.

---

## How to execute this handoff

1. **Initialize the repo** (`git init`, pnpm, Next 15, Convex) — Slice 0.
2. Drive each slice spec-first: page specs in `C-UX-Scenarios/` for UI; FR consequences in the PRD as the acceptance checklist; `data-model.md`/`payment-rails.md` for backend.
3. **Test as you go** — never batch payment/correctness testing to the end (SM-C1).
4. Resolve each parked architecture decision at the slice noted above, not before.

See `slice-01-proof-path.md` for the fully-detailed first slice (work items + acceptance criteria).

---

_WDS Phase 5 — Agentic Development. Plan, not yet code: the live Telegram/Stars stack must be built and verified in an initialized repo with runtime access._
