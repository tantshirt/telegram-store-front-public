---
title: Telegram Store Front
status: final
created: 2026-06-26
updated: 2026-06-26
---

# PRD: Telegram Store Front
*Working title — confirm.*

## 0. Document Purpose

This PRD defines the **first public release (v1) of an open-source, self-hostable Telegram Mini App storefront skeleton**. The primary reader is the **build team** producing the skeleton, and — by extension — the **developer adopter** who will clone, configure, and self-host it. It is structured Glossary-first: features are grouped, Functional Requirements (FRs) are nested under them with globally stable IDs, cross-cutting Non-Functional Requirements (NFRs) live in their own section, and every inferred decision is tagged inline `[ASSUMPTION: …]` and indexed in §13. Implementation-level material (concrete tech stack, mechanism options still open for the architect, and schemas for deferred features) lives in the companion **`addendum.md`** — this PRD describes *capabilities and contracts*, not *how to build them*. It builds on two existing inputs: **`Telegram Mini App Storefront Lifecycle.md`** (project root) and the **`_bmad-output/specs/spec-telegram-storefront/`** spec set (SPEC, stack, data-model, payment-rails, delivery-and-tracking, architecture); it does not duplicate them.

## 1. Vision

In-Telegram commerce is exploding, but the tooling is bimodal: thin no-code builders that stop at "cart + pay," and bespoke agency builds nobody can reuse. There is no production-grade, open-source **skeleton** a developer can clone to stand up a *correct* storefront — one that handles the parts that actually bite in production: payment idempotency under webhook retries, anti-oversell inventory, the Telegram Stars digital-only policy boundary, and reliable post-purchase notifications. **Telegram Store Front** is that skeleton.

It is a mobile-first storefront that runs as a **Telegram Mini App**: buyers discover products, pay without leaving Telegram (**Stars** for digital goods, hosted **card checkout** for physical goods), and track fulfillment live; owners manage catalog, dispatch orders, and issue refunds from a lightweight dashboard. The skeleton ships with a **runnable Hello-Store slice** so a developer goes from `git clone` to a real Stars payment in minutes — the developer experience *is* the product.

It matters because the platform moment is real (Stars maturing, Telegram's wallet now live to tens of millions, the Apple/Google in-app-payment rules actively loosening) and the correctness bar for "real money" is non-trivial. A skeleton that bakes in the hard guarantees — exactly-once payment fulfillment, no oversell, validated Telegram auth, audited mutations — lets every adopter start from "production-shaped" instead of rediscovering the same landmines. v1 is deliberately a **lean happy-path core**: the smallest set of capabilities that proves the full purchase-to-delivery lifecycle works correctly, released under **MIT**.

## 2. Target User

### 2.1 Jobs To Be Done

**Primary persona — the Developer Adopter** (indie dev, small studio, or freelancer building a store for a client or themselves):
- When I want to launch a Telegram storefront, I want to **start from a correct foundation** so I don't rediscover payment-idempotency and oversell bugs the hard way, in production, with real money.
- When I evaluate an open-source skeleton, I want to **get it running end-to-end fast** (clone → configured → a real Stars payment) so I can trust it before investing.
- When I extend it, I want **clear extension points** (swap currency, couriers, tax rules; add a product type) so I'm not forced to fork the core.
- When I hand it to a client/merchant, I want the **owner-facing surface to already work** (catalog, dispatch, refunds) so I'm shipping a working foundation, not a throwaway demo — while knowing exactly which parts I must harden first (owner auth and production secrets; see §10.1 Production-Readiness).

**Served-through actors** (the skeleton must enable them, but they are not who the PRD is *written for*):
- **Buyer** — discover, pay inside Telegram, track delivery, get the goods.
- **Owner** — manage catalog, fulfill orders, issue refunds.

### 2.2 Non-Users (v1)

- **Multi-merchant SaaS operators** — v1 is single-Shop, self-hosted. No tenancy, billing, or platform-ops layer. `[ASSUMPTION: single-Shop-per-deployment for v1; multi-tenancy is a future fork.]`
- **Non-developers** — there is no hosted "sign up and sell" path; adoption requires cloning and configuring a repo.
- **Buyers outside Telegram** — there is no standalone web checkout in v1; the storefront lives in the Mini App.

### 2.3 Key User Journeys

- **UJ-1. Sam stands up a live store before lunch.** *(headline — this journey defines the primary success metric)*
  - **Persona + context:** Sam, a solo developer, is evaluating the skeleton for a client. Wants proof it works before committing.
  - **Entry state:** Fresh `git clone`, no prior setup, following the README.
  - **Path:** copies `.env.example` → `.env`; creates a bot via BotFather and pastes the token; runs the Convex + Next.js dev setup and the tunnel; seeds the Hello-Store; opens the Mini App from the bot.
  - **Climax:** Sam buys the seeded digital product with **Telegram Stars**, sees the order recorded with a human-readable order number, and gets the confirmation DM from the bot. Real money moved, in-Telegram, on a fresh clone.
  - **Resolution:** Sam now has a running, correct foundation and starts swapping in the client's catalog and branding.
  - **Edge case:** if `initData` validation fails (wrong bot token / stale clock), the README's troubleshooting section names the exact cause; Sam fixes the token and retries.

- **UJ-2. Mara buys a digital good with Stars without leaving the chat.**
  - **Persona + context:** Mara, browsing a creator's shop inside Telegram, wants a downloadable template.
  - **Entry state:** authenticated transparently via Telegram `initData`; no signup.
  - **Path:** browses catalog → opens product → taps the Telegram **MainButton** to pay → completes the native Stars purchase UI.
  - **Climax:** payment confirms; she immediately gets access to the digital good and a confirmation DM with her order number.
  - **Resolution:** order shows as completed in her order view; she can re-open the access grant later.

- **UJ-3. Dev buys a physical good and watches it arrive.**
  - **Persona + context:** Dev orders a physical item; cares about knowing where it is.
  - **Entry state:** authenticated; one unit in stock.
  - **Path:** adds to cart → enters shipping address → pays via hosted **card checkout** → returns to the Mini App.
  - **Climax:** the unit was **reserved at checkout** so a concurrent buyer couldn't grab it; payment confirms exactly once even though the webhook fired twice; the live tracking screen shows the status stepper advance from *Paid → Preparing → Dispatched*.
  - **Resolution:** Dev taps "Track delivery," follows the courier link, and sees *Delivered* with a proof-of-delivery photo.

- **UJ-4. Owen fulfills and, when needed, refunds.**
  - **Persona + context:** Owen runs the shop from the owner dashboard.
  - **Entry state:** authenticated to the dashboard (passcode + TOTP).
  - **Path:** opens the fulfillment queue (oldest paid physical order first) → attaches tracking (pastes a courier link *or* picks a carrier preset + number) → bumps status to *Dispatched*, later *Delivered* with a photo.
  - **Climax:** each update appends to the order's event timeline, advances the buyer's live tracker, and reliably notifies the buyer. When a buyer asks for a refund, Owen issues it from the order; the refund posts to the original rail, the order flips to *refunded*, and the action is audited.
  - **Resolution:** the order is closed out, the buyer is notified, and every sensitive action is in the audit log.

## 3. Glossary

- **Skeleton** — the open-source, self-hostable codebase this PRD specifies. The product itself. Adopted by a Developer Adopter; not a hosted service.
- **Developer Adopter** — the primary user: a developer who clones, configures, and self-hosts the Skeleton. Singular customer of the PRD.
- **Mini App** — the Telegram WebView surface where the storefront runs. Hosts both the Buyer storefront and the Owner Dashboard.
- **Buyer** — an end customer who purchases through the Mini App. Identified by Telegram identity.
- **Owner** — the operator of a single Shop; manages catalog, fulfillment, and refunds via the Owner Dashboard.
- **Shop** — the single merchant context in a deployment. One Shop per deployment in v1. Owns Products, Orders, Shipments.
- **Product** — a sellable item belonging to a Shop. Has a `type` of **digital** or **physical** (drives the payment Rail). May have Variants.
- **Variant** — a purchasable variation of a Product (e.g., size) with its own inventory and price delta.
- **Cart** — a Buyer's in-progress selection within a Shop; reactive; converts to an Order at checkout.
- **Order** — a confirmed purchase. Carries a per-Shop sequential **Order Number**, a coarse **Order Status**, and one or more Shipments (physical) or an access grant (digital).
- **Order Status** — the coarse, Buyer-facing state of an Order: `pending_payment → paid → processing → shipped → completed`, with `cancelled` / `refunded` exits. **Derived** from Shipment state, never set directly by the Owner.
- **Order Number** — human-readable, per-Shop sequential identifier (e.g., `#1042`) surfaced in DMs, tracking, and support.
- **Rail** — a payment method: **Stars** (digital goods only), **Card** (physical goods, hosted checkout), with **TON** as a deferred future Rail.
- **Stars** — Telegram's native digital currency (XTR). The mandatory Rail for digital goods under Apple/Google policy.
- **Card** — hosted card checkout (PSP-hosted) for physical goods; card data never touches the Skeleton.
- **Payment** — a record of a money movement on a Rail for an Order, deduplicated by an **Idempotency Key**.
- **Idempotency Key** — `<rail>:<externalId>` (e.g., the Telegram charge id or PSP payment-intent id); guarantees exactly-once fulfillment under webhook retries.
- **Reservation** — a short-lived inventory hold created at checkout to prevent oversell; committed on payment, released on cancel/expiry.
- **Shipment** — a fulfillment unit for a physical Order; carries a Shipment Status and a tracking link or pickup details.
- **Shipment Status** — granular fulfillment state (`pending → dispatched → in_transit → out_for_delivery → delivered`, with `failed`/`returned` exits) that the Order Status is derived from.
- **Owner Dashboard** — the authenticated owner surface inside the Mini App for catalog, fulfillment, and refunds.
- **Notification Outbox** — a transactional queue of Buyer notifications, drained by a retrying background job (never fire-and-forget).
- **Provider Pack** — a swappable configuration bundle (currency, courier presets, tax rule) that localizes the Skeleton; a **SEA pack** ships as the worked example.
- **Hello-Store** — the seeded sample Shop + Products that make a fresh clone demonstrably end-to-end on first run.

## 4. Features

*FRs are numbered globally (FR-1…FR-N) with stable IDs. Glossary terms are used verbatim.*

### 4.1 Telegram-Native Authentication

**Description:** Buyers are authenticated transparently using Telegram's signed `initData` — no signup, no separate login. The Skeleton validates `initData` server-side and establishes a session. Realizes UJ-1, UJ-2. `[ASSUMPTION: v1 validates initData per request and issues a short-lived session token; the exact identity model (stateless vs. session vs. hybrid JWT) is an architecture decision — see addendum.]`

#### FR-1: Validate Telegram identity
A Buyer's Telegram identity is established by server-side validation of `initData`. Realizes UJ-2.
**Consequences (testable):**
- `initData` is validated with HMAC-SHA256 keyed by `HMAC_SHA256("WebAppData", botToken)`; an invalid hash is rejected with no session created.
- `auth_date` older than the configured max age (default 24h) is rejected as stale.
- A replayed `initData` (same `query_id`) is rejected after first use.
- On success, the Buyer's user record is upserted and a session is returned.
**Out of Scope:** owner authentication (see FR-18); any non-Telegram login.

### 4.2 Catalog & Product Browsing

**Description:** Buyers browse a Shop's active Products, open product detail with Variants and images, and run a simple text search. Reactive — listing reflects inventory/price changes without a refresh. Realizes UJ-2, UJ-3. `[ASSUMPTION: search is lowercased substring match in v1; full-text search is out of scope.]`

#### FR-2: Browse catalog
A Buyer can list a Shop's active Products with image, name, and price. Realizes UJ-2.
**Consequences (testable):**
- Only Products with `isActive = true` appear.
- Price displays in the Shop's configured currency (from the Provider Pack).
- Listing updates reactively when a Product is activated/deactivated or its price changes.

#### FR-3: View product detail with variants
A Buyer can open a Product to see its description, images, and selectable Variants with per-Variant price and availability. Realizes UJ-2, UJ-3.
**Consequences (testable):**
- Each Variant shows availability derived as `inventory − active Reservations` (see FR-9).
- A Variant with zero availability is shown as unavailable and cannot be added to Cart.

#### FR-4: Search products
A Buyer can text-search Products within a Shop.
**Consequences (testable):**
- Query matches case-insensitively against product name/description as a substring.
- Inactive Products never appear in results.

### 4.3 Cart

**Description:** A Buyer has one reactive Cart per Shop. Adding/removing items and quantity changes update live totals without polling. Realizes UJ-3. `[ASSUMPTION: discount codes are deferred to v2 to keep v1 lean; the Cart total is subtotal + (delivery fee for physical, see FR-7) + tax line if configured.]`

#### FR-5: Manage cart
A Buyer can add a Product/Variant to their Cart, change quantity, and remove items.
**Consequences (testable):**
- Cart is keyed to (Buyer, Shop); a Buyer has at most one active Cart per Shop.
- Adding a quantity exceeding current availability is rejected with a clear message.
- Cart totals recompute reactively on any line change.

#### FR-6: Enforce single-rail carts
A Cart cannot mix digital and physical Products. Realizes UJ-2, UJ-3.
**Consequences (testable):**
- Adding a physical Product to a Cart containing digital Products (or vice versa) is rejected with guidance to check out separately.
- *Rationale:* digital→Stars and physical→Card are different Rails and Telegram policy forbids mixing (see §10).

### 4.4 Checkout & Payments

**Description:** Checkout routes by Product type to the correct Rail — **Stars** for digital, **Card** for physical — and fulfills the Order **only on terminal payment success**, **exactly once**. This is the correctness heart of the Skeleton. Realizes UJ-2, UJ-3.

#### FR-7: Physical checkout (Card)
A Buyer with a physical Cart can provide a shipping address, see a priced total (including delivery fee from the active Provider Pack), and pay via hosted Card checkout. Realizes UJ-3.
**Consequences (testable):**
- An Order is created in `pending_payment` with a Reservation placed for each line (FR-9) before the payment session opens.
- The Order **snapshots** each line's product type, unit price, currency, and the order total at creation; these are not re-read from the catalog at fulfillment.
- Card data is entered only in the PSP-hosted surface; it never reaches the Skeleton (see §10 PCI).
- The inbound PSP webhook is rejected unless its signature verifies (NFR-10).
- The Order is fulfilled only on the terminal `payment success` webhook, processed idempotently (FR-10), and only if the paid amount and currency match the snapshot.
- Delivery fee is computed from the Provider Pack rule matching the address; pickup is fee-free. `[ASSUMPTION: delivery pricing is a flat per-zone rule in the Provider Pack; complex rate tables are out of scope for v1.]`

#### FR-8: Digital checkout (Stars)
A Buyer with a digital Cart can pay with Telegram Stars via the native invoice flow. Realizes UJ-2.
**Consequences (testable):**
- A Stars invoice is created and opened via the Mini App's native invoice UI; the invoice payload carries a compact **signed token** (order id + nonce), 1–128 bytes, verified server-side before trust.
- The Order **snapshots** the Stars price and currency (XTR) at creation.
- The inbound Telegram webhook is rejected unless its secret-token matches (NFR-10).
- The pre-checkout query is answered within Telegram's ~10s window against already-loaded state.
- The Order is fulfilled **only** on `successful_payment` (never on pre-checkout), processed idempotently (FR-10), and only if the paid amount and currency match the snapshot.
- A `/paysupport` bot command responds with the Buyer's recent Orders and refund instructions. `[ASSUMPTION: /paysupport is a minimal handler listing recent orders + refund guidance; rich support threads are deferred.]`

#### FR-9: Inventory reservation (anti-oversell)
The system holds stock at checkout so concurrent Buyers cannot both buy the last unit. Realizes UJ-3.
**Consequences (testable):**
- A Reservation is created per line at checkout with an expiry (default 15 min); availability is `inventory − Σ active Reservations`.
- Two concurrent checkouts for the last unit result in **exactly one** Order proceeding to payment.
- A Reservation's lifetime **covers the open payment window** — it is not released while a payment session it backs is still open (Card sessions can outlive the default hold; the hold is extended or re-checked accordingly).
- If a payment succeeds against an expired/released Reservation, the system re-checks availability and, when stock is gone, **fails safely with an automatic refund** rather than overselling.
- On payment success the Reservation is **committed** (stock is not decremented a second time); on cancel/expiry it is released by a background sweep.

#### FR-10: Exactly-once payment fulfillment
Payment fulfillment is idempotent across Rails. Realizes UJ-2, UJ-3.
**Consequences (testable):**
- Each Payment is keyed by an Idempotency Key `<rail>:<externalId>`; a duplicate webhook/event for an already-`succeeded` Payment is a no-op.
- Two deliveries of the same payment webhook produce **one** paid Order, **one** inventory commit, and **one** confirmation notification.
- **Order-level paid guard:** an Order already `paid` rejects any second *distinct* successful Payment (re-opened invoice, double-tap, duplicate session) and auto-refunds it — deduplication is per-Order, not only per-charge.
- Fulfillment verifies the Payment amount and currency match the Order snapshot (FR-7, FR-8) before marking the Order `paid`.
- Order paid-state, Payment record, inventory commit, and notification enqueue happen in a single transactional mutation.

### 4.5 Order Confirmation & Records

**Description:** On payment, an Order is finalized with a human-readable Order Number, a basic receipt, and a reliably-delivered confirmation. Realizes UJ-1, UJ-2, UJ-3.

#### FR-11: Finalize order with order number
A paid Order receives a per-Shop sequential Order Number. Realizes UJ-1.
**Consequences (testable):**
- Order Numbers are sequential per Shop with no gaps under concurrent checkouts.
- The Order Number appears in the confirmation DM, tracking screen, and `/paysupport`.

#### FR-12: Issue receipt and confirmation
A Buyer receives a confirmation for a paid Order. Realizes UJ-2.
**Consequences (testable):**
- A confirmation notification is enqueued to the Notification Outbox within the paying mutation (FR-19), not fired ad hoc.
- The receipt shows line items, totals, and the Order Number. `[ASSUMPTION: receipt is an in-app/DM summary; branded PDF + full tax-invoice generation is deferred.]`

### 4.6 Minimal Digital Fulfillment

**Description:** A paid digital Order grants the Buyer access to the digital good, via a grant that can be revoked on refund. Realizes UJ-2. `[ASSUMPTION: v1 grants access via a stored link/file delivered in-app or by DM, with a simple grant status (active/revoked); download caps and time-expiry remain deferred to v2.]`

#### FR-13: Grant (and revoke) digital access
On a paid digital Order, the Buyer is granted a revocable access grant to the digital good.
**Consequences (testable):**
- Access is granted only after FR-10 confirms payment.
- The grant carries a status of `active` or `revoked`; access is denied when `revoked`.
- Refunding a digital Order sets its grant to `revoked` (see FR-17), closing the refund-and-keep gap.
- The Buyer can re-open an `active` grant from their Order view after first delivery.

### 4.7 Order Tracking & Owner Dispatch

**Description:** Buyers see a live tracking screen; Owners drive it from a dispatch workflow. Owners set only Shipment Status; Order Status is derived. Realizes UJ-3, UJ-4.

#### FR-14: Live order tracking
A Buyer can view live fulfillment progress for a physical Order. Realizes UJ-3.
**Consequences (testable):**
- The tracking screen shows a status stepper, a reverse-chronological event timeline, and either a "Track delivery" link or pickup address + collection code.
- The screen updates reactively as the Owner advances the Shipment (no manual refresh).
- When delivered, a proof-of-delivery photo is shown if present.

#### FR-15: Owner dispatch workflow
An Owner can attach tracking to a paid physical Order and advance its Shipment Status. Realizes UJ-4. `[ASSUMPTION: v1 models one Shipment per Order; multi-shipment/split fulfillment is deferred (the schema permits it).]`
**Consequences (testable):**
- The fulfillment queue lists paid physical Orders not yet delivered, oldest first.
- The Owner can attach tracking by **pasting a courier link** *or* by **selecting a carrier preset + entering a tracking number** (URL built from the preset template); if a pasted link is present, it wins. When a preset is chosen, its carrier logo is shown to the Buyer.
- For a pickup Order, the system issues a collection code at fulfillment; marking the Order collected requires that code.
- Marking `delivered` accepts an optional proof-of-delivery photo, stored privately and shown to the Buyer (FR-14).
- Each update upserts the Shipment, appends an event to the timeline, and enqueues a Buyer notification (FR-19).
- Illegal Shipment Status transitions (e.g., `delivered → pending`) are rejected.

#### FR-16: Derive order status from shipments
Order Status is computed from Shipment Status, not set directly. Realizes UJ-3, UJ-4.
**Consequences (testable):**
- Any Shipment dispatched ⇒ Order is `shipped`; all Shipments delivered ⇒ Order is `completed`.
- A `returned` Shipment does **not** itself move money or mark the Order `refunded`; the refund is a separate, audited action (FR-17).
- The Owner has no control that sets Order Status directly.

### 4.8 Refunds

**Description:** An Owner can refund a paid Order to its original Rail. Buyer-initiated returns/RMA are deferred. Realizes UJ-4. `[ASSUMPTION: v1 supports Owner-initiated refunds only; Buyer-initiated cancellation, returns, and RMA windows are deferred to v2.]`

#### FR-17: Owner-initiated refund
An Owner can refund a paid Order. Realizes UJ-4.
**Consequences (testable):**
- The refund is issued on the Order's original Rail (Stars refund API for Stars; PSP refund for Card).
- The refund is idempotent: re-issuing a refund for an already-`refunded` Payment is a no-op.
- The money-moving refund call runs under NFR-11: it is recorded transactionally and retried/compensated, so a crash after the external call cannot double-refund or silently drop the refund.
- Refunding a digital Order revokes its access grant (FR-13).
- Owner-facing Stars amounts (including refund amounts) are shown **net** of Telegram's IAP fee, never gross.
- On refund, the Order flips to `refunded`, the Payment is marked `refunded`, the action is written to the audit log, and the Buyer is notified (FR-19).
- The refund action is authorized: only the Owner of the Order's Shop may issue it.

### 4.9 Owner Dashboard

**Description:** A lightweight authenticated surface for the Owner to manage catalog, orders, and refunds. Realizes UJ-4. `[ASSUMPTION: single-owner auth via passcode + TOTP in v1; multi-admin roles/RBAC are deferred. A production auth provider (e.g., hosted IdP) is recommended but out of scope.]`

#### FR-18: Owner dashboard operations
An authenticated Owner can manage the Shop. Realizes UJ-4.
**Consequences (testable):**
- Owner access requires passcode + TOTP; failed auth grants no access to owner operations.
- The Owner can CRUD Products and Variants, upload product images, and list/filter Orders.
- The Owner can issue refunds (FR-17) and view the audit log.
- Every sensitive operation (price edit, refund, shipment update) writes an audit-log entry with actor, action, entity, and timestamp.

### 4.10 Reliable Notifications

**Description:** Buyer notifications (payment confirmed, shipment updates, refunds) are delivered through a transactional Notification Outbox so a crash or transient failure never silently drops a critical message. Realizes UJ-2, UJ-3, UJ-4.

#### FR-19: Transactional notification outbox
Buyer notifications are enqueued transactionally and delivered with retry. Realizes UJ-3.
**Consequences (testable):**
- Notifications are written to the Outbox inside the same mutation that produced the event (paid, dispatched, refunded) — never fire-and-forget.
- A background job drains the Outbox with exponential backoff; after a configurable max attempts (default 5) a row is marked `failed` and surfaced to the Owner Dashboard and the error sink.
- A transient Telegram API failure does not lose the notification.

### 4.11 Observability

**Description:** Core commerce events and errors are captured so an Owner/Adopter can see funnel and failures. `[ASSUMPTION: v1 emits a core event set and wires error reporting; deep dashboards/cohorts are out of scope.]`

#### FR-20: Commerce event telemetry
The system emits core commerce events and reports errors.
**Consequences (testable):**
- `product_viewed`, `add_to_cart`, `checkout_started`, and `order_paid` are emitted, attributed to the Telegram user and Shop.
- Server and client errors are reported to the configured error sink.

### 4.12 Self-Host Setup & Hello-Store

**Description:** The Skeleton must be **demonstrably runnable on a fresh clone** — this is the headline success driver (SM-1). It ships configuration, docs, and a seeded Hello-Store so a Developer Adopter reaches a real Stars payment quickly. Realizes UJ-1.

#### FR-21: Fresh-clone runnable Hello-Store
A Developer Adopter can take a fresh clone to a live store taking a real Stars payment by following the README. Realizes UJ-1.
**Consequences (testable):**
- A `.env.example` enumerates every config value with inline guidance; the app refuses to start (with a clear message) if a *required* secret is missing.
- **Secrets are tiered:** a **minimal Hello-Store set** (bot token + backend URL) is enough to reach a first Stars payment; Card/TON/media/analytics secrets (PSP, R2, PostHog, Sentry) are optional and the app degrades gracefully without them.
- The README specifies supported **OS/runtime versions** and a concrete **dev-tunnel procedure** — obtaining the URL, registering the Telegram webhook, setting the BotFather Mini App domain, and what to redo when the tunnel URL rotates.
- The README covers BotFather setup, backend + frontend run, the dev tunnel, and seeding the Hello-Store.
- **Measurement basis (SM-1/SM-2):** from a defined start-state (clean machine with the named prerequisites) a developer *unfamiliar with the codebase* reaches a paid Hello-Store Stars order **end-to-end without source edits**.
- A troubleshooting section names the common failure causes (bad bot token, stale clock → `initData` failure, missing/rotated tunnel).

#### FR-22: Provider Pack extensibility
A Developer Adopter can localize the Skeleton by swapping a Provider Pack without editing core logic.
**Consequences (testable):**
- A Provider Pack is a **defined interface** — currency, courier presets, tax-line rule, and address validation; core logic depends only on the interface, never on a specific pack.
- **Two packs ship** to validate the seam: a minimal **generic/default pack** and a **SEA pack** (TH/VN couriers, local currency, VAT line).
- Switching or adding a pack changes displayed currency, available courier presets, address validation, and the tax line with **no core-code change**.

**Notes:** Shipping two packs (generic default + SEA) proves the core is genuinely pack-agnostic rather than coupled to one hard-coded region.

## 5. Non-Goals (Explicit)

- **Not a hosted SaaS.** No multi-tenancy, no sign-up-and-sell, no platform billing. Self-hosted, single-Shop per deployment.
- **Not a no-code builder.** Adoption requires cloning and configuring a repo.
- **Not a carrier integration.** Tracking is paste-a-link or templated-URL only; no carrier-webhook ingestion in v1. (The data model reserves a `carrier_webhook` event source for a future version; v1 event sources are owner/system only.)
- **Not a payments processor.** Card data is handled exclusively by the PSP-hosted surface; the Skeleton is not in PCI scope beyond redirect/webhook handling.
- **Not a tax-compliance engine.** v1 shows a configurable tax line; it does not produce jurisdiction-compliant e-tax invoices.
- **Not becoming a general e-commerce platform.** Scope is in-Telegram commerce; no standalone web storefront in v1.

## 6. MVP Scope

### 6.1 In Scope (v1 — lean happy-path core)
- Telegram-native auth (FR-1).
- Catalog, product detail with Variants, substring search (FR-2–FR-4).
- Reactive Cart with single-Rail enforcement (FR-5–FR-6).
- Stars (digital) and Card (physical) checkout with anti-oversell Reservations and exactly-once fulfillment (FR-7–FR-10).
- Order finalization: Order Number, receipt summary, reliable confirmation (FR-11–FR-12).
- Digital fulfillment with **revocable** access grants (FR-13).
- Live order tracking + Owner dispatch with derived Order Status, pickup codes, and proof-of-delivery photo (FR-14–FR-16).
- Owner-initiated refunds, transactionally protected and net-of-fee aware (FR-17).
- Owner Dashboard: catalog CRUD, images, order list, refunds, audit log (FR-18).
- Reliable Notification Outbox (FR-19).
- Core observability (FR-20).
- Fresh-clone runnable Hello-Store with tiered secrets + Provider Pack interface shipping two packs (generic + SEA) (FR-21–FR-22).
- Webhook authenticity, money-moving reliability, and the full open-source lifecycle surface (NFR-10, NFR-11, §9).

### 6.2 Out of Scope for MVP
- **TON crypto Rail** — deferred; was always optional. Re-introduce as a Provider-Pack-style Rail in v2.
- **Internal credit wallet / ledger** — deferred; adds accounting surface without proving the core lifecycle.
- **Advanced digital entitlements** (download caps, time-expiry, license-key delivery) — deferred; v1 includes revoke-on-refund (FR-13/FR-17) but not download limits or expiry.
- **Discount codes** — deferred to keep checkout lean.
- **Buyer-initiated cancellation, returns, RMA** — deferred; only Owner-initiated refunds in v1.
- **Payout/settlement reconciliation** (per-Rail gross/fee/net dashboards) — deferred; v1 does commit to showing owner-facing Stars amounts **net** of fee (FR-17), but not a full reconciliation view.
- **Growth/retention** — wishlist, buyer-gated reviews, referrals, abandoned-cart nudges, back-in-stock alerts — all deferred.
- **Support messaging threads** — deferred; `/paysupport` minimal handler only.
- **Multi-admin roles/RBAC**, **Stars subscriptions**, **full e-tax invoicing** — deferred to future.
- **Deep carrier-API/webhook integration** — paste-link / templated-URL tracking only.

## 7. Why Now

- **Stars is maturing and the IAP rules are loosening.** Telegram's own docs signal that paying for digital goods with Stars is poised to work across all platforms (today the mobile take rate is ~32% vs ~3–4% on desktop). `[ASSUMPTION: this is in flux — re-verify the current Apple/Google Stars policy before locking payment behavior; see Open Questions.]`
- **Telegram's wallet and TON reach are now mainstream** (the in-app wallet went live to tens of millions of US users in mid-2025), expanding the addressable buyer base for in-Telegram commerce.
- **The OSS gap is real and unfilled.** Existing builders stop at "cart + pay"; none ship a production-grade, correctness-first, self-hostable skeleton. The window to be the reference implementation is open.

## 8. Cross-Cutting NFRs

*System-wide quality attributes. These are as load-bearing as the FRs — they are the reason a developer adopts a skeleton instead of writing their own.*

- **NFR-1 (Payment correctness).** Fulfillment is exactly-once per Idempotency Key across all Rails; duplicate webhooks/events never double-charge, double-credit, or double-notify (validates FR-10, FR-17).
- **NFR-2 (No oversell).** Under concurrent checkout for the last unit, exactly one Order proceeds to payment (validates FR-9).
- **NFR-3 (Auth integrity).** All `initData` is validated server-side (HMAC, `auth_date` freshness, replay protection); `initDataUnsafe` is never trusted (validates FR-1).
- **NFR-4 (Notification reliability).** Critical Buyer notifications are transactional + retried, never fire-and-forget (validates FR-19).
- **NFR-5 (Auditability).** Every sensitive mutation (refund, price edit, shipment update) is recorded with actor, action, entity, and timestamp (validates FR-18).
- **NFR-6 (Mobile-first WebView).** UI respects safe-area insets; the primary checkout CTA is the Telegram MainButton; tracking/cart/order views are reactive (no polling).
- **NFR-7 (Secrets hygiene).** All secrets are supplied via environment only; none are committed; missing required secrets fail fast with a clear message (supports FR-21).
- **NFR-8 (Rate limiting).** Expensive/abusable operations are rate-limited with configurable defaults (e.g., checkout attempts and `initData` validations per Buyer per minute; image uploads per Owner) — also bounding reservation-exhaustion griefing. `[ASSUMPTION: concrete default thresholds and the mechanism (audit-counter vs. dedicated table) are an architecture decision — see addendum.]`
- **NFR-9 (Performance — DX budget).** Median fresh-clone-to-first-Stars-payment ≤ 30 minutes for a developer following the README (this is SM-1, elevated to an NFR because DX is the product).
- **NFR-10 (Webhook authenticity).** Every inbound payment/event webhook is cryptographically verified before processing — PSP signature for Card, secret-token for Telegram, confirmed on-chain tx for any future crypto Rail. Unverified payloads are rejected and never fulfill an Order (validates FR-7, FR-8).
- **NFR-11 (Money-moving reliability).** External money-moving calls (refunds, and any fulfillment that follows a successful payment) are recorded transactionally and retried/compensated — never fire-and-forget — so a crash after the external call cannot double-refund, double-fulfill, or silently drop the action (validates FR-10, FR-17).

## 9. Adopter Surface, Extensibility & Open-Source Lifecycle

*The Skeleton's "public surface" is what a Developer Adopter depends on and extends. Treat these as a contract — for an OSS project people will build businesses on, the lifecycle policies are as load-bearing as the code.*

**Extension contracts**
- **Configuration contract.** The environment variables in `.env.example` are the adopter-facing config surface; each is documented and marked required-vs-optional (with the minimal Hello-Store set called out, FR-21). Breaking changes to required config are called out in release notes.
- **Provider Pack contract.** Currency, courier presets, tax rule, and address validation are read through the Provider Pack interface (FR-22); adopters add a pack without forking core. Packs are the expected community contribution.
- **Product-type extension.** The digital/physical type drives Rail routing; the structure anticipates additional types (e.g., a future credit pack) without rewriting checkout.

**Open-source lifecycle**
- **Security disclosure.** Ships a `SECURITY.md` with a private disclosure channel, expected response window, and a supported-versions statement — non-negotiable for a payments/auth skeleton handling real money.
- **Contribution model.** Ships contribution guidelines (how to propose a Provider Pack, coding/test expectations, PR review and CLA/DCO stance) so the project is safe to accept outside contributions.
- **Dependency policy.** Security-critical dependencies (the `initData` validator, payment/bot SDKs) are version-pinned; a documented update cadence governs bumps. `[ASSUMPTION: exact pinning tool/lockfile policy is an implementation detail — see addendum.]`
- **Versioning & breaking-change policy.** Semantic versioning; breaking changes to the config contract, Provider Pack interface, or data model are called out in release notes with a migration note. Pre-1.0 may carry breaking changes, always flagged.
- **Upgrade & data migration.** Adopters who customized can pull upstream releases via a documented upgrade path; schema changes ship with migrations safe to run against live Order/Payment data.
- **License.** Released under **MIT**.

## 10. Constraints & Guardrails

**Compliance & policy**
- **Stars is digital-only.** Physical goods must use Card; mixing Rails in one Order is forbidden (FR-6) — this is Apple/Google policy enforced via Telegram, not optional.
- **`/paysupport` is mandatory** for any bot selling digital goods via Stars (FR-8).
- **Fulfill only on terminal success**, never on pre-checkout authorization (FR-8, FR-10).
- **Consumer/VAT/data law** is the Adopter's responsibility; the Skeleton provides hooks (tax line, audit log) but makes no jurisdictional compliance guarantee.

**Privacy & data**
- Buyer identity is Telegram-native; the Skeleton stores the minimum PII needed for fulfillment (e.g., shipping address for physical Orders) and nothing more by default.

**Security / PCI**
- Card entry happens only in the PSP-hosted surface; card data never transits or rests in the Skeleton. The Skeleton handles only redirect + signed webhook.
- Owner Dashboard is gated by passcode + TOTP; a production IdP is recommended (out of scope).

**Economics**
- Owner-facing Stars amounts are always shown **net** of Telegram's IAP fee (≈⅓ on mobile) and the ~21-day Fragment settlement hold is disclosed — never gross figures that overstate take-home (FR-17).

### 10.1 Production-Readiness (read before taking real money)

The Skeleton is *production-shaped*, not *production-complete*. An Adopter going live with real money MUST consciously address the following — they are deliberately left to the Adopter, and the README states this prominently:
- **Owner authentication.** v1 ships passcode + TOTP as a skeleton; replace with a hardened IdP before production (FR-18).
- **Provider/PSP accounts & live keys.** Card, media, and analytics secrets are the Adopter's own production credentials, not bundled.
- **Webhook endpoints & secrets** must be registered with production URLs and verified (NFR-10).
- **Legal/compliance** — consumer-refund law, VAT/tax, and data-protection obligations are the Adopter's (see Compliance & policy above).
- **Secrets & hosting hardening** — production secret storage, rate-limit thresholds (NFR-8), and backups are the Adopter's responsibility.

## 11. Success Metrics

**Primary**
- **SM-1: Time-to-running-store.** Median elapsed time for a developer to go from `git clone` to a **successful live Stars payment**, measured on the basis defined in FR-21 (clean-machine start-state, a developer unfamiliar with the codebase, README only, minimal Hello-Store secret set). **Target: ≤ 30 minutes.** Validates FR-21, FR-1, FR-8 (and NFR-9).

**Secondary**
- **SM-2: Fresh-clone success rate.** Of N clean-environment setup attempts (the FR-21 basis), the percentage that reach a paid Hello-Store Order without source edits or manual debugging. **Target: ≥ 90%** over a sample of at least 10 attempts. Validates FR-21.
- **SM-3: Correctness under stress.** A repeatable test suite demonstrates **zero oversell** and **zero double-charge/double-fulfillment** under: concurrent checkout for the last unit; duplicated webhooks; a **payment that succeeds after its Reservation expired** (FR-9); and **two distinct successful charges for one Order** (FR-10 order-level guard). **Target: 0 failures.** Validates FR-9, FR-10, NFR-1, NFR-2, NFR-10, NFR-11.
- **SM-4: Adoption.** GitHub stars, forks, and self-reported deployed instances over the first two quarters post-launch. **Target: tracked, no hard threshold for v1.** Validates the overall thesis.

**Counter-metrics (do not optimize)**
- **SM-C1: Setup time at the expense of safety.** Time-to-running-store must **not** be reduced by weakening defaults — disabling `initData` validation, shipping committed secrets, or relaxing idempotency. Counterbalances SM-1. If setup gets faster while NFR-1/NFR-3/NFR-7 regress, that is a failure, not a win.
- **SM-C2: Adoption via demos, not real use.** Star/fork counts must **not** be chased with marketing that inflates vanity metrics while SM-2/SM-3 stagnate. Counterbalances SM-4.

## 12. Open Questions

1. **Telegram Stars policy state.** Re-verify the current Apple/Google rule on Stars-for-digital across platforms (mobile take-rate, all-platform availability) before locking FR-8 behavior. *(Research follow-up; flagged from landscape research.)*
2. **Identity/session model.** Stateless per-request `initData`, session token, or hybrid short-lived JWT? Architecture decision feeding FR-1. *(See addendum for options.)*
3. **Order-number atomicity.** Confirm the concrete per-Shop counter pattern that guarantees gapless sequence under concurrency (FR-11). *(Architecture.)*
4. **Rate-limit mechanism & thresholds** (NFR-8): audit-counter reuse vs. dedicated table, and the concrete default limits.
5. **Tax-line semantics** in the SEA pack: VAT line only vs. capturing buyer tax details — confirm v1 stays at "line only."
6. **Reservation-window strategy** (FR-9): extend-on-payment-open vs. re-check-at-payment — the architect picks the concrete mechanism that satisfies the "covers the open payment window" requirement.

*(Resolved during finalize: digital fulfillment depth → revoke-on-refund is in v1, FR-13.)*

## 13. Assumptions Index

*Every `[ASSUMPTION]` in this PRD, surfaced for explicit confirmation:*
- §2.1/§2.2 — Single-Shop-per-deployment for v1; multi-tenancy is a future fork.
- §4.1 (FR-1) — v1 validates `initData` per request + issues a short-lived session token; final identity model is an architecture call.
- §4.2 — Search is lowercased substring match; no full-text search.
- §4.3 — Discount codes deferred to v2; total = subtotal + delivery (physical) + optional tax line.
- §4.4 (FR-7) — Delivery pricing is a flat per-zone Provider-Pack rule; no complex rate tables.
- §4.4 (FR-8) — `/paysupport` is a minimal handler (recent orders + refund guidance).
- §4.5 (FR-12) — Receipt is an in-app/DM summary; no branded PDF / tax invoice.
- §4.6 (FR-13) — Digital fulfillment is a revocable access grant; download caps and time-expiry deferred.
- §4.7 (FR-15) — v1 models one Shipment per Order; multi-shipment/split fulfillment deferred.
- §4.8 (FR-17) — Owner-initiated refunds only; Buyer RMA/returns deferred.
- §4.9 (FR-18) — Single-owner passcode + TOTP; multi-admin RBAC deferred; production IdP recommended, out of scope.
- §4.11 (FR-20) — Core event set + error reporting only; no deep analytics.
- §7 — Stars/IAP policy and the cited fee/reach figures are in flux; re-verify before locking payment behavior.
- §8 (NFR-8) — Rate-limit thresholds and mechanism are an architecture decision.
- §9 — Dependency pinning tool/lockfile policy is an implementation detail.
