# Project Brief: Telegram Store Front

> Complete Strategic Foundation

**Created:** 2026-06-26
**Author:** Dre
**Brief Type:** Complete
**Source synthesis:** PRD (`prd-Telegram Store Front-2026-06-26`), spec set (`spec-telegram-storefront`), and `Telegram Mini App Storefront Lifecycle.md`. This brief distills the strategy already captured in those documents into WDS form; it does not replace them.

---

## Vision

**Telegram Store Front is an open-source, self-hostable skeleton for building a *correct* Telegram Mini App storefront.**

In-Telegram commerce is growing fast, but the tooling is bimodal: thin no-code builders that stop at "cart + pay," and bespoke agency builds nobody can reuse. There is no production-grade, open-source foundation a developer can clone to stand up a storefront that handles the parts that actually bite in production — payment idempotency under webhook retries, anti-oversell inventory, the Telegram Stars digital-only policy boundary, and reliable post-purchase notifications.

This skeleton is that foundation. It is a mobile-first storefront running as a **Telegram Mini App**: buyers discover products, pay without leaving Telegram (**Stars** for digital goods, hosted **card checkout** for physical goods), and track fulfillment live; owners manage catalog, dispatch orders, and issue refunds from a lightweight dashboard. It ships with a runnable **Hello-Store** slice so a developer goes from `git clone` to a real Stars payment in minutes — **the developer experience *is* the product.**

v1 is deliberately a **lean happy-path core**: the smallest set of capabilities that proves the full purchase-to-delivery lifecycle works correctly, with the hard guarantees baked in (exactly-once fulfillment, no oversell, validated Telegram auth, audited mutations). Released under **MIT**.

---

## Positioning Statement

**For** indie developers, small studios, and freelancers building a Telegram storefront for a client or themselves, **who** need a trustworthy starting point instead of rediscovering payment and inventory landmines in production with real money, **Telegram Store Front** is **an open-source, self-hostable Mini App storefront skeleton** that **boots to a real Stars payment on a fresh clone in under 30 minutes and bakes in the correctness guarantees that matter for money.** **Unlike** no-code builders that stop at "cart + pay" or one-off agency builds nobody can reuse, **it is production-shaped, correctness-first, and built to be extended — not forked.**

**Breakdown:**

- **Target Customer:** The Developer Adopter — an indie dev, small studio, or freelancer self-hosting a single Telegram storefront.
- **Need/Opportunity:** Start from a correct foundation that already handles payment idempotency, anti-oversell, Telegram auth, and reliable notifications — verifiable before committing.
- **Category:** Open-source, self-hostable Telegram Mini App commerce skeleton (a reference implementation, not a SaaS or a no-code builder).
- **Key Benefit:** `git clone` → configured → a real Stars payment, fast — with the hard correctness guarantees built in.
- **Differentiator:** Production-shaped correctness (exactly-once fulfillment, no oversell, validated auth, audited mutations) plus clean extension points (Provider Packs, product types) — under MIT.

---

## Business Model

**Type:** Open-source project (MIT). Non-commercial / community reference implementation — **no direct revenue model in v1.**

There is no hosted service, no tenancy, no platform billing. "Success" is adoption and trust, not ARR (see Success Criteria). Value accrues to the maintainer(s) as reputation, ecosystem position ("the reference implementation"), and a base that downstream commercial work (client builds, hosted forks, Provider Pack ecosystem) can be launched from later.

> ✅ **Confirmed by Dre (2026-06-27): pure OSS, no monetization layer in v1.** No paid tier, no sponsored packs, no paid support. Value accrues as adoption + reputation. (May revisit post-v1 — not a v1 commitment.)

---

## Ideal Customer Profile (ICP)

**Primary persona — the Developer Adopter.** An indie developer, small studio, or freelancer building a Telegram store for a client or for themselves. They are technical (comfortable cloning a repo, setting env vars, running a dev tunnel), value correctness, and are evaluating whether to trust this skeleton *before* investing real time. Their jobs:

- **Start from a correct foundation** — don't rediscover payment-idempotency and oversell bugs the hard way, in production, with real money.
- **Prove it fast** — get from clone → configured → a real Stars payment end-to-end, so trust is earned before investment.
- **Extend without forking** — swap currency, couriers, tax rules; add a product type via clear extension points.
- **Ship a working foundation to a client** — owner-facing surface (catalog, dispatch, refunds) already works, while knowing exactly which parts to harden first (owner auth, production secrets).

### Secondary Users

These are **served-through actors** — the skeleton must enable them, but the product is *written for* the Developer Adopter:

- **Buyer** — an end customer inside Telegram. Discovers products, pays without leaving the chat, tracks delivery, receives the goods. Authenticated transparently via Telegram `initData` — no signup.
- **Owner** — the operator of a single Shop. Manages catalog, fulfills orders (dispatch, tracking, proof-of-delivery), and issues refunds from the Owner Dashboard.

**Non-users (v1):** multi-merchant SaaS operators (single-Shop, self-hosted only), non-developers (no hosted sign-up-and-sell path), and buyers outside Telegram (no standalone web checkout).

---

## Success Criteria

**Primary**
- **SM-1 — Time-to-running-store:** median elapsed time for a developer (unfamiliar with the codebase, README only, clean machine, minimal Hello-Store secrets) to go from `git clone` to a **successful live Stars payment**. **Target: ≤ 30 minutes.**

**Secondary**
- **SM-2 — Fresh-clone success rate:** of ≥10 clean-environment attempts, the share that reach a paid Hello-Store order with no source edits or manual debugging. **Target: ≥ 90%.**
- **SM-3 — Correctness under stress:** a repeatable test suite shows **zero oversell** and **zero double-charge/double-fulfillment** under concurrent last-unit checkout, duplicated webhooks, payment-after-reservation-expiry, and two distinct successful charges on one order. **Target: 0 failures.**
- **SM-4 — Adoption:** GitHub stars, forks, and self-reported deployed instances over the first two quarters. **Tracked; no hard threshold for v1.**

**Counter-metrics (do not optimize against safety):**
- **SM-C1:** setup time must not be cut by weakening defaults (disabling `initData` validation, committing secrets, relaxing idempotency).
- **SM-C2:** adoption must not be chased with vanity marketing while SM-2/SM-3 stagnate.

---

## Competitive Landscape

| Alternative | What it does | Where it falls short |
|---|---|---|
| **No-code Telegram store builders** (e.g. bot-shop builders, "@shop"-style tools) | Fast to a cart + pay flow; non-technical friendly | Stop at "cart + pay"; closed; no correctness guarantees; can't be extended or self-owned; you don't control the code |
| **Bespoke agency / freelance builds** | Tailored to one client | Not reusable; quality varies; every build re-solves payment idempotency, oversell, auth from scratch |
| **General e-commerce platforms** (Shopify, WooCommerce, Medusa) | Mature commerce engines | Not Telegram-native; no Stars/Mini App integration; heavyweight for an in-chat storefront |
| **Roll-your-own from Telegram docs** | Full control | Highest risk — the developer personally rediscovers every production landmine, with real money on the line |

### Our Unfair Advantage

- **Correctness-first by construction.** Exactly-once payment fulfillment, anti-oversell reservations, server-side `initData` validation, transactional notification outbox, and audited mutations are *built in* — not left as an exercise. This is the reason to adopt rather than write your own.
- **DX is the product.** A fresh clone is demonstrably end-to-end (Hello-Store + tiered secrets), so trust is earned in minutes, not weeks.
- **Extend, don't fork.** The Provider Pack interface (currency, couriers, tax, address validation) ships with *two* packs (generic + SEA) to prove the seam is real, and product types are designed to extend without rewriting checkout.
- **Open and ownable.** MIT-licensed, self-hostable, single-Shop — the adopter owns the code and the data. Plus a real OSS lifecycle surface (`SECURITY.md`, contribution model, semver, migration path) that makes it safe to build a business on.
- **Timing.** Stars is maturing, the IAP rules are loosening, Telegram's wallet is mainstream — and no production-grade OSS reference implementation exists yet. The window to *be* that reference is open.

---

## Constraints

**Compliance & policy**
- **Stars is digital-only.** Physical goods must use Card; mixing Rails in one order is forbidden — Apple/Google policy enforced via Telegram, not optional.
- **`/paysupport` is mandatory** for any bot selling digital goods via Stars.
- **Fulfill only on terminal payment success**, never on pre-checkout authorization.
- **Consumer / VAT / data law is the Adopter's responsibility.** The skeleton provides hooks (tax line, audit log) but makes no jurisdictional compliance guarantee.

**Security / PCI**
- Card entry happens **only** in the PSP-hosted surface; card data never transits or rests in the skeleton (redirect + signed webhook only).
- Owner Dashboard is gated by passcode + TOTP in v1; a production IdP is recommended but out of scope.

**Privacy**
- Buyer identity is Telegram-native; store the minimum PII needed for fulfillment (e.g., shipping address for physical orders) and nothing more by default.

**Economics**
- Owner-facing Stars amounts are always shown **net** of Telegram's IAP fee (≈⅓ on mobile); the ~21-day Fragment settlement hold is disclosed. Never gross figures.

**Scope guardrails (v1 is a lean core — explicitly deferred):** TON crypto rail, internal credit wallet/ledger, advanced digital entitlements (download caps, expiry, license keys), discount codes, buyer-initiated returns/RMA, payout/settlement reconciliation, growth/retention features, support threads, multi-admin RBAC, full e-tax invoicing, deep carrier-API integration.

**Production-readiness (the skeleton is *production-shaped*, not *production-complete*):** before taking real money the Adopter must harden owner auth (replace passcode+TOTP with an IdP), supply their own live PSP/media/analytics keys, register production webhook endpoints + secrets, meet their legal/compliance obligations, and harden secret storage, rate limits, and backups.

---

## Platform & Device Strategy

**Primary Platform:** Telegram Mini App (WebView surface inside the Telegram client).

**Supported Devices:**
Mobile-first — Telegram on iOS and Android are the primary targets; Telegram Desktop/Web are functional secondary surfaces. Both the Buyer storefront and the Owner Dashboard live inside the Mini App.

**Device Priority:** Mobile (iOS / Android Telegram clients) → Desktop/Web Telegram.

**Interaction Models:**
- Native Telegram **MainButton** as the primary checkout CTA.
- Reactive views (catalog, cart, order, live tracking) — no manual refresh, no polling.
- Transparent auth via Telegram `initData` — no login screen for buyers.
- Native Stars invoice UI for digital payments; PSP-hosted redirect for card.

**Technical Requirements:**
- **Offline Functionality:** None required for v1 (commerce flows assume connectivity; reactivity depends on a live backend connection).
- **Native Features:** Telegram WebApp API (MainButton, safe-area insets, theme params, native invoice/`openInvoice`), bot DMs for notifications, BotFather Mini App domain configuration.

**Platform Rationale:**
The product *is* in-Telegram commerce — buyers never leave the chat, and the Stars rail only exists inside Telegram. A Mini App is the only surface that delivers transparent auth, native payments, and in-chat presence. There is intentionally **no** standalone web storefront in v1.

**Future Platform Plans:**
TON rail as a Provider-Pack-style addition; the data model already reserves seams (e.g., `carrier_webhook` event source, multi-shipment) for later. Multi-tenancy remains a future fork, not a roadmap item for this skeleton.

**Design Implications:**
- Mobile-first layouts that respect Telegram safe-area insets and theme parameters (light/dark from Telegram).
- Checkout flows built around the MainButton, not custom in-page buttons.
- Live, reactive states everywhere (tracking stepper, cart totals, availability) — design for "updates without refresh."
- Two distinct surfaces in one app: a buyer storefront (discovery → pay → track) and an owner dashboard (catalog → fulfill → refund), with the owner surface gated.
- A first-run / Hello-Store experience that *demonstrates* correctness (real order number, confirmation DM) — the demo is a feature.

**Development Implications:**
- **Frontend:** Next.js 15 (App Router) + React + Tailwind, on Vercel.
- **Mini App bridge:** Telegram WebApp API via `@telegram-apps/sdk` / `@tma.js/sdk`.
- **Backend:** Convex (queries/mutations/actions/httpActions/scheduled functions); mutations are the only place tables change → underpins idempotency + outbox.
- **`initData` validation:** official HMAC scheme via `@tma-js/init-data-node` (max-age + replay protection).
- **Payments:** Telegram Stars (XTR) via Bot Payments for digital; Stripe hosted Checkout for card; TON deferred.
- **Media:** Cloudflare R2 for public product images; Convex File Storage for small/private assets.
- **Observability:** PostHog (proxied) for commerce events; Sentry for errors.
- **Owner auth (skeleton):** passcode + TOTP → HTTP-only session/JWT.
- **Identity model is an open architecture decision** (stateless per-request vs. session token vs. short-lived JWT) — see Additional Context.

---

## Tone of Voice

**For UI Microcopy & System Messages**

> ✅ **Confirmed by Dre (2026-06-27).** This tone is applied across all 21 page specs' microcopy.

The audience inside the app splits in two: **developers** (setup, dashboard, errors) who want precise, no-nonsense, technically credible copy, and **buyers** (storefront) who want plain, reassuring, friction-free copy — especially around money. The shared thread: **trustworthy and clear, because this app moves real money.**

### Tone Attributes

1. **Trustworthy:** Calm and exact, especially around payments, refunds, and errors. Never breezy about money.
2. **Clear:** Plain language over cleverness. Say what happened and what to do next.
3. **Developer-credible:** For owner/dev surfaces — precise, accurate, respects the reader's competence; names the real cause in errors.
4. **Lightweight:** Minimal, unintrusive; the UI gets out of the way of the transaction.

### Examples

**Error Messages:**
- ✅ "Couldn't verify your Telegram session. This is usually a wrong bot token or a clock that's out of sync — check both and retry."
- ❌ "Oops! Something went wrong 😬"

**Button Text:**
- ✅ "Pay with Stars" / "Track delivery" / "Issue refund"
- ❌ "Let's go!" / "Proceed to the next step of your journey"

**Empty States:**
- ✅ "No orders yet. When a buyer checks out, it'll show up here."
- ❌ "It's lonely in here... 🦗"

**Success Messages:**
- ✅ "Paid. Order #1042 confirmed — we've sent the buyer a confirmation."
- ❌ "Woohoo!! You did it!! 🎉🎉"

### Guidelines

**Do:**
- State the outcome plainly, then the next action.
- In errors, name the likely cause (this *is* the DX promise).
- Show money exactly — net of fees for owners, with the order number.
- Keep buyer copy reassuring and short; keep dev copy precise.

**Don't:**
- Use hype, exclamation spam, or emoji to paper over a money/error moment.
- Be vague ("something went wrong") when the cause is knowable.
- Be cute on the storefront's payment path — confidence beats personality there.

---

*Note: Tone of Voice applies to UI microcopy (labels, buttons, errors, system messages). Strategic content (headlines, feature descriptions) is handled per-page in later phases.*

---

## Additional Context

**Open architecture/decision questions carried from the PRD** (resolved later, in Phase 3/architecture — flagged here so they're not lost):
1. **Telegram Stars policy state** — re-verify the current Apple/Google rule on Stars-for-digital across platforms before locking payment behavior.
2. **Identity/session model** — stateless per-request `initData`, session token, or hybrid short-lived JWT.
3. **Order-number atomicity** — the concrete per-Shop counter pattern guaranteeing a gapless sequence under concurrency.
4. **Rate-limit mechanism & thresholds** — audit-counter reuse vs. dedicated table, and concrete defaults.
5. **Tax-line semantics** in the SEA pack — VAT line only vs. capturing buyer tax details.
6. **Reservation-window strategy** — extend-on-payment-open vs. re-check-at-payment.

**Key reference documents:** PRD (`_bmad-output/planning-artifacts/prds/prd-Telegram Store Front-2026-06-26/prd.md`), spec set (`_bmad-output/specs/spec-telegram-storefront/`), source lifecycle doc (`Telegram Mini App Storefront Lifecycle.md`).

---

## Business Context

- **Primary Goal:** Become the open-source reference implementation for correct, self-hosted Telegram Mini App commerce — proven by fast, reliable fresh-clone adoption.
- **Solution:** A lean, correctness-first, MIT-licensed Mini App storefront skeleton with a runnable Hello-Store, exactly-once payments, anti-oversell inventory, and extensible Provider Packs.
- **Target Users:** Developer Adopters (primary); Buyers and Owners (served-through).

*Full strategic analysis (business goals, personas, driving forces) is developed in [Phase 2: Trigger Mapping](../B-Trigger-Map/).*

---

## Next Steps

This complete brief provides the strategic foundation for all design work:

- [ ] **Phase 2: Trigger Mapping** — map the Developer Adopter's (and served-through Buyer/Owner) psychology to business goals
- [ ] **Phase 3: Scenarios** — outline the key user journeys (UJ-1…UJ-4) as UX scenarios
- [ ] **Phase 4: UX Design** — sketch and specify the Mini App pages
- [ ] **Phase 5: Design System** — build custom components as patterns emerge
- [ ] **Phase 6/7: Finalization & Go-Live**

---

_Generated by Whiteport Design Studio — synthesized from existing PRD + spec set_
