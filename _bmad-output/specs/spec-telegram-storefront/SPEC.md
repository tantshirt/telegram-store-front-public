---
id: SPEC-telegram-storefront
companions:
  - architecture-diagrams.md
  - data-model.md
  - stack.md
  - payment-rails.md
  - delivery-and-tracking.md
sources:
  - ../../../Telegram Mini App Storefront Lifecycle.md
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability only — consult them only if you need narrative rationale or the worked reference code this contract intentionally omits.

# Mobile-First Telegram Mini App Storefront

## Why

This is a **vision to realize plus an opportunity to capture**: an open-source, self-hostable skeleton that makes real in-Telegram commerce buildable, not just a hello-world demo. Selling inside Telegram is newly viable — Stars settle digital goods natively, Mini Apps give a near-native mobile UX, and Convex supplies a reactive backend — but every existing tutorial stops at "list a product and take a Star," leaving the production gaps (anti-oversell, delivery tracking, entitlements, refunds, payouts, reliable notifications) for each builder to rediscover. The audience is **developers shipping a storefront for a small merchant**, primarily in **Southeast Asia**, who need the full customer↔owner commerce lifecycle handled correctly from auth through settlement. This spec is the anchor: it fixes the lifecycle and its hard constraints (Telegram policy, payment idempotency, oversell safety) so downstream design resolves against them rather than re-deriving them.

## Capabilities

- **CAP-1** — Telegram-native authenticated entry
  - **intent:** A user can open the Mini App from the bot and have their Telegram identity established as an app session without a separate login.
  - **success:** A launch with valid `initData` upserts a user and yields a usable session; tampered, expired, or replayed `initData` is rejected with no session.

- **CAP-2** — Catalog browse and product detail
  - **intent:** A shopper can browse a shop's catalog and open a product to see variants, images, and buyer reviews.
  - **success:** Catalog and product-detail views render from live queries; only active products appear; a product with variants lets the shopper pick one before adding to cart.

- **CAP-3** — Live cart with discounts
  - **intent:** A shopper can add/remove items and apply a discount code, seeing totals update without a page reload.
  - **success:** Cart totals (subtotal, discount, total) recompute reactively on every change; an invalid/expired/over-limit code is rejected and does not alter the total.

- **CAP-4** — Physical checkout with priced delivery
  - **intent:** A shopper buying physical goods can enter a shipping address, choose a delivery method, and see the delivery fee before paying.
  - **success:** Checkout selects a matching shipping rate from the address and shows a delivery fee (₿0 for pickup, waived above any free-shipping threshold) folded into the order total before payment is initiated.

- **CAP-5** — Anti-oversell inventory reservation
  - **intent:** The system holds stock for a shopper at checkout so two shoppers cannot both buy the last unit.
  - **success:** Available-to-sell reflects stock minus active holds; a hold expires and releases on a timer if unpaid; payment commits the hold without a second decrement; concurrent checkouts for one remaining unit yield exactly one paid order.

- **CAP-6** — Pay for digital goods with Telegram Stars
  - **intent:** A shopper can pay for a digital order using Telegram Stars from inside the Mini App.
  - **success:** An invoice opens via the WebApp; on the `successful_payment` event the order is marked paid exactly once (idempotent on charge id) and fulfillment is triggered; webhook retries cause no double-credit.

- **CAP-7** — Pay with TON (optional crypto rail)
  - **intent:** A crypto-native shopper can pay an order in TON.
  - **success:** The app shows the exact pay-to address, amount, and required comment; a matching on-chain transaction (by amount + comment) marks the payment succeeded exactly once and finalizes the order.

- **CAP-8** — Pay for physical goods with card via Stripe
  - **intent:** A shopper can pay for a physical order by card.
  - **success:** A Stripe hosted Checkout opens; on `payment_intent.succeeded` the order is finalized idempotently; card data never passes through the app.

- **CAP-9** — Internal credit wallet
  - **intent:** A user can top up internal credits with Stars and spend them on digital goods.
  - **success:** A Stars top-up posts a credit ledger entry; spending posts matching debits; `balanceAfter` is consistent; credits cannot be cashed out to the user.

- **CAP-10** — Order confirmation with order number and receipt
  - **intent:** On payment, a buyer receives a confirmation carrying a human-readable order number and a receipt.
  - **success:** Each paid order gets a per-shop sequential number (e.g. `#1042`) surfaced in the DM, tracking screen, and `/paysupport`; a branded receipt is retrievable; the confirmation DM is delivered reliably (via outbox, survives a transient API failure).

- **CAP-11** — Live customer order tracking
  - **intent:** A buyer can watch their order progress from paid to delivered.
  - **success:** The order screen shows a status stepper, a reverse-chronological event timeline, a working "Track delivery" link (or pickup address + collection code), and once delivered a proof-of-delivery photo — all updating live as the owner posts events, without polling.

- **CAP-12** — Owner dispatch and fulfillment
  - **intent:** An owner can work a queue of paid orders, attach delivery/tracking, and advance status.
  - **success:** Paid physical orders appear oldest-first; one action sets delivery method + tracking (pasted link or carrier preset + number), optional driver/ETA, and shipment status; each save appends a timeline event, derives the order status, audits, and enqueues a customer notification.

- **CAP-13** — Secure revocable digital entitlements
  - **intent:** A buyer of a digital good gets a scoped grant to download/license/channel access that can be revoked.
  - **success:** Payment issues an entitlement; downloads pass through a check that enforces scope and a max-download count and returns a short-lived URL; a refund revokes the entitlement so further access is denied.

- **CAP-14** — Per-order customer support messaging
  - **intent:** A buyer can ask the shop about an order and get a reply.
  - **success:** A buyer can open/continue a per-order thread; the owner replies from the dashboard; the buyer is notified and sees the reply in-app; `/paysupport` surfaces or opens a thread.

- **CAP-15** — Cancellation, returns, and refunds
  - **intent:** A buyer can cancel before dispatch or request a return after, and get refunded; the owner can process it.
  - **success:** Cancellation is allowed only while `paid`/`processing` with no dispatched shipment, runs the rail's refund path, releases reservations, and audits; post-dispatch becomes an RMA → return → refund; every transition follows the allowed-transition map.

- **CAP-16** — Per-rail payout reconciliation
  - **intent:** An owner can see what they will actually be paid, per rail, net of fees and holds.
  - **success:** Each rail's settlements reconcile against recorded payments showing gross, fee, net, and availability date (e.g. Stars +21 days, net-of-IAP-fee); owners never see gross Stars presented as take-home.

- **CAP-17** — Owner dashboard
  - **intent:** An owner can manage catalog, orders, discounts, and product media.
  - **success:** The owner can CRUD products/variants (soft-delete via active flag), upload images to R2 via presigned URLs, manage discount codes with usage stats, view/filter orders, and issue Stars/Stripe refunds — each sensitive action audited.

- **CAP-18** — Growth and retention
  - **intent:** The shop can recover abandoned carts and re-engage shoppers.
  - **success:** Abandoned carts past a threshold trigger a bot nudge; shoppers can wishlist products and get back-in-stock alerts when inventory crosses zero; referral codes reward referrer and referee; reviews are gated to buyers.

- **CAP-19** — Observability
  - **intent:** Operators can see funnels and errors across the app.
  - **success:** Key commerce events (`product_viewed`, `add_to_cart`, `checkout_started`, `order_paid`) reach PostHog attributed to Telegram user and shop; client and backend errors reach Sentry.

- **CAP-20** — Open-source skeleton and hello-store slice
  - **intent:** A developer can clone, configure, and run a working storefront end-to-end.
  - **success:** The repo ships a documented layout, `.env.example`, and a setup runbook (BotFather, Convex, tunnel, Stars/Stripe/TON); the hello-store slice runs: open Mini App → validate `initData` → list one product → pay with Stars → record order → bot DM confirmation.

## Constraints

- **Telegram Stars are digital-only.** Stars (XTR) may settle only digital goods/services; physical goods must use card/PSP rails. This is Apple/Google app-store policy, not a preference. *[verified]*
- **No mixed-rail orders.** A basket mixing digital and physical goods must be split into separate orders (one Stars/credits, one card) for compliance and accounting.
- **`initData` is validated server-side.** HMAC-SHA256 keyed by `sha256("WebAppData", botToken)`, with `auth_date` expiry and replay protection. The client is never trusted.
- **Payment fulfillment is idempotent and final-event-only.** Dedupe every webhook by external charge/intent/tx id; deliver goods only on the terminal success event (`successful_payment` / `payment_intent.succeeded` / confirmed TON tx), never on `pre_checkout_query`. Answer `pre_checkout_query` within ~10s against already-loaded state.
- **`/paysupport` is mandatory** for any bot selling digital goods via Stars. *[verified]*
- **`invoice_payload` is ~1–128 bytes** and must carry a compact signed token (order id + nonce) decoded and verified server-side before the order id is trusted.
- **Stars economics are surfaced net.** Stars settle to TON via Fragment with a ~21-day hold and a large mobile-IAP fee (~⅓); owner-facing figures show net, not gross. *[verified]*
- **Inventory cannot oversell.** Availability = stock − active holds; payment commits the hold rather than re-decrementing; stale holds are released on a timer.
- **Notifications go through a transactional outbox** drained by a cron with retry/backoff — never fire-and-forget, because Convex actions are not auto-retried.
- **Order status is derived, not set.** `orders.status` is coarse and aggregated across all shipments (any dispatched ⇒ `shipped`; all delivered ⇒ `completed`); owners set only shipment status; an explicit allowed-transition map rejects illegal jumps and every transition is audited.
- **Mobile-first WebView.** Respect content/safe-area insets; the primary checkout CTA is the Telegram MainButton.
- **Reviews are buyer-gated.** Only a verified buyer of a product may review it.
- **Secrets via environment only.** Bot token, R2, Stripe, TON, Sentry/PostHog keys live in env vars, never in the repo.

## Non-goals

- **No deep carrier-API integration.** Tracking is paste-a-link or a templated tracking URL only; no embedded live carrier map and no carrier-webhook ingestion (left as future work).
- **No production owner-auth provider.** Passcode + TOTP is the skeleton's model; integrating Clerk/Auth0 is left to real deployments.
- **No mixed digital+physical order.** (See constraint — split orders.)
- **No user-facing credit cash-out.** Credits are spend-only inside the shop; the seller withdraws via Fragment.
- **No hosted multi-tenant SaaS.** The deliverable is a self-hosted open-source skeleton, not a managed product.
- **No full-text/relevance search.** Simple lowercased substring matching only; an external search engine is explicitly deferred.

## Success signal

The hello-store vertical slice runs end-to-end on a fresh clone: a user opens the Mini App, `initData` is validated, a product is listed, paid for with Stars, recorded as an order, and confirmed by a bot DM. Beyond that slice, the full lifecycle is demonstrable: a physical order can be placed with a reserved unit, paid by card, dispatched with a tracking link, tracked live by the buyer through to a delivered+proof state, refunded on request, and reconciled into a per-rail net payout — with no oversell and no double-charge under webhook retries.

## Assumptions

- Primary market is Southeast Asia (Thailand/Vietnam), inferred from the delivery taxonomy and TH 7% VAT references; mobile-first assumed throughout.
- One bot per deployment (single `TELEGRAM_BOT_TOKEN`); the schema supports multiple shops under that bot.
- The skeleton targets developers who fork and self-host, not non-technical merchants directly.
- Card data never touches the app — Stripe hosted Checkout is the boundary — keeping PCI scope minimal.

## Open Questions

- **Identity model:** stateless-per-request `initData`, a server session token, or a hybrid short-lived Convex JWT? The source leans hybrid but does not commit. Downstream auth design needs one answer.
- **TON matching:** single shared address + memo, or a unique address per order? Both are presented; pick one before building CAP-7.
- **Stars subscriptions:** recurring Stars / paid-channel access is mentioned but not designed — in scope for v1?
- **Multi-admin roles:** `shopAdmins` / `adminUserIds` is sketched but not finalized — in scope for v1?
- **Tax scope:** full TH VAT tax-invoice compliance (buyer details, `taxInvoiceId`), or just a VAT line on the receipt?
- **Rate limiting:** reuse `auditLog` counters, or a dedicated `rateLimits` table?
