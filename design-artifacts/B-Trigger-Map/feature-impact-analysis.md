# Feature Impact Analysis: Telegram Store Front

> PRD feature groups scored against the prioritized personas, to confirm v1 scope and set design/build priority order.

**Created:** 2026-06-26
**Source:** PRD §4 (FR-1…22), §6 (MVP scope); Trigger Map driving forces.

← Back to [Trigger Map](00-trigger-map.md)

---

## Scoring

**Primary persona — Devin (⭐):** High = 5 · Medium = 3 · Low = 1
**Other personas — Owen, Bea:** High = 3 · Medium = 1 · Low = 0

**Max possible score:** 11 (Devin 5 + Owen 3 + Bea 3)
**Must-Have threshold:** **7+**, OR Primary High (Devin = 5)

> Note: the PRD already scoped all of these into v1's lean core. This analysis isn't re-cutting scope — it **confirms** each feature earns its place and gives a **design/build priority order** keyed to the driving forces. The "Defer" tier maps to the PRD's own out-of-scope list (§6.2), included to show alignment.

---

## Prioritized Features

| Rank | Feature (FR) | Devin ⭐ | Owen | Bea | Score | Decision |
|------|--------------|:------:|:----:|:---:|:-----:|----------|
| 1 | Exactly-once payment fulfillment (FR-10) | 5 | 3 | 3 | **11** | Must — correctness heart |
| 1 | Reliable Notification Outbox (FR-19) | 5 | 3 | 3 | **11** | Must |
| 3 | Inventory reservation / anti-oversell (FR-9) | 5 | 3 | 1 | **9** | Must |
| 3 | Stars digital checkout (FR-8) | 5 | 1 | 3 | **9** | Must |
| 3 | Owner-initiated refund, net-of-fee (FR-17) | 5 | 3 | 1 | **9** | Must |
| 6 | Telegram-native auth (FR-1) | 5 | 0 | 3 | **8** | Must |
| 7 | Fresh-clone Hello-Store + tiered secrets (FR-21) | 5 | 0 | 0 | **5** | **Must (Primary High)** — *the headline (SM-1)* |
| 7 | Provider Pack extensibility (FR-22) | 5 | 0 | 0 | **5** | **Must (Primary High)** — D+3/D−5 |
| 7 | OSS lifecycle surface — SECURITY/contrib/semver (§9) | 5 | 0 | 0 | **5** | **Must (Primary High)** — D−5 |
| 10 | Card physical checkout (FR-7) | 3 | 1 | 3 | **7** | Must |
| 10 | Live order tracking (FR-14) | 3 | 1 | 3 | **7** | Must |
| 10 | Owner dispatch workflow (FR-15) | 3 | 3 | 1 | **7** | Must |
| 10 | Digital access grant + revoke (FR-13) | 3 | 1 | 3 | **7** | Must |
| 14 | Owner Dashboard + audit log (FR-18) | 3 | 3 | 0 | **6** | Consider → in v1 (enables FR-15/17) |
| 14 | Cart + single-rail enforcement (FR-5–6) | 3 | 0 | 3 | **6** | Consider → in v1 (policy correctness) |
| 16 | Order number + receipt (FR-11–12) | 3 | 1 | 1 | **5** | Consider → in v1 (supports B−2) |
| 16 | Catalog browse / detail / search (FR-2–4) | 1 | 1 | 3 | **5** | Consider → in v1 (table stakes for Bea) |
| 18 | Derive order status from shipments (FR-16) | 3 | 1 | 0 | **4** | Consider → in v1 (correctness of state) |
| 18 | Commerce event telemetry (FR-20) | 3 | 1 | 0 | **4** | Consider → in v1 (thin observability) |

---

## Decisions

### Must Have MVP (Primary High OR score ≥ 7) — the correctness + DX core
- Exactly-once payment fulfillment (FR-10) — 11
- Reliable Notification Outbox (FR-19) — 11
- Inventory reservation / anti-oversell (FR-9) — 9
- Stars digital checkout (FR-8) — 9
- Owner-initiated refund, net-of-fee (FR-17) — 9
- Telegram-native auth (FR-1) — 8
- Fresh-clone Hello-Store + tiered secrets (FR-21) — Primary High *(headline / SM-1)*
- Provider Pack extensibility (FR-22) — Primary High
- OSS lifecycle surface (§9) — Primary High
- Card physical checkout (FR-7) — 7
- Live order tracking (FR-14) — 7
- Owner dispatch workflow (FR-15) — 7
- Digital access grant + revoke (FR-13) — 7

### Consider for MVP (4–6) — supporting features the core depends on (all retained in v1)
- Owner Dashboard + audit log (FR-18) — 6
- Cart + single-rail enforcement (FR-5–6) — 6
- Order number + receipt (FR-11–12) — 5
- Catalog browse / detail / search (FR-2–4) — 5
- Derive order status from shipments (FR-16) — 4
- Commerce event telemetry (FR-20) — 4

### Defer (PRD §6.2 — confirmed out of v1)
- TON crypto rail · internal credit wallet/ledger · advanced digital entitlements (download caps, expiry, license keys) · discount codes · buyer-initiated cancellation/returns/RMA · payout/settlement reconciliation dashboards · growth/retention (wishlist, reviews, referrals, abandoned-cart, back-in-stock) · support-message threads · multi-admin RBAC · Stars subscriptions · full e-tax invoicing · deep carrier-API/webhook integration.

---

## Design Priority Order (what to sketch/build first)

1. **The proof path (SM-1):** fresh-clone → Hello-Store → Stars checkout → confirmation. This is FR-21 + FR-1 + FR-8 + FR-10 + FR-19 + FR-11/12. Get a developer to a paid order fast — *this is the demo that sells the product.*
2. **The correctness surfaces:** reservation/anti-oversell (FR-9), physical card checkout (FR-7), refund (FR-17) — the features that *visibly demonstrate* the guarantees Devin is evaluating.
3. **The operating + tracking loop:** owner dashboard (FR-18), dispatch (FR-15), live tracking (FR-14), derived status (FR-16) — Owen and Bea's surfaces.
4. **The extensibility & lifecycle story:** Provider Packs (FR-22), OSS lifecycle (§9) — what makes adoption *stick* (D−3/D−5).

---

← Back to [Trigger Map](00-trigger-map.md)

_Generated with Whiteport Design Studio framework_
_Strategic input for Phase 3: Scenarios and Phase 4: UX Design_
