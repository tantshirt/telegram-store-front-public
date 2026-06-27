# Business Goals: Telegram Store Front

> Vision and SMART objectives — the "why" the whole trigger map serves.

**Created:** 2026-06-26
**Author:** Dre
**Source:** PRD §1, §11; Phase 1 brief

← Back to [Trigger Map](00-trigger-map.md)

---

## Vision

**Become the open-source reference implementation for *correct*, self-hosted Telegram Mini App commerce.**

In-Telegram commerce is growing fast, but the tooling is bimodal: thin no-code builders that stop at "cart + pay," and bespoke agency builds nobody can reuse. There is no production-grade, open-source skeleton a developer can clone to stand up a storefront that handles the parts that actually bite in production — payment idempotency under webhook retries, anti-oversell inventory, the Telegram Stars digital-only policy boundary, and reliable post-purchase notifications.

Telegram Store Front is that skeleton: a developer goes from `git clone` to a real Stars payment in minutes, starting *production-shaped* rather than rediscovering the same landmines with real money. Released under **MIT**.

---

## Strategic Objectives (SMART)

### Objective 1 — Trust through speed *(headline)*
- **Statement:** A developer unfamiliar with the codebase reaches a real Stars payment on a fresh clone, fast.
- **Metric:** SM-1 — median elapsed time, `git clone` → successful live Stars payment.
- **Target:** **≤ 30 minutes**, measured on the FR-21 basis (clean machine, named prerequisites, README only, minimal Hello-Store secret set).
- **Why it's #1:** This is the product's core promise. DX *is* the product — elevated to NFR-9 because of it.

### Objective 2 — Reliable adoption
- **Statement:** The clone "just works" without manual debugging.
- **Metric:** SM-2 — fresh-clone success rate over ≥10 clean-environment attempts.
- **Target:** **≥ 90%** reach a paid Hello-Store order with no source edits.

### Objective 3 — Correctness you can prove
- **Statement:** The hard guarantees hold under stress, demonstrably.
- **Metric:** SM-3 — repeatable suite: concurrent last-unit checkout, duplicated webhooks, payment-after-reservation-expiry, two distinct successful charges on one order.
- **Target:** **0 failures** (zero oversell, zero double-charge/double-fulfillment).

### Objective 4 — Ecosystem traction
- **Statement:** The project is adopted as *the* reference implementation.
- **Metric:** SM-4 — GitHub stars, forks, self-reported deployed instances.
- **Target:** Tracked over the first two quarters post-launch; no hard threshold for v1.

---

## Counter-Goals (Guardrails — do not optimize against)

- **SM-C1 — Setup speed at the expense of safety.** Time-to-running-store must not be cut by weakening defaults (disabling `initData` validation, committing secrets, relaxing idempotency). If setup gets faster while NFR-1/NFR-3/NFR-7 regress, that's a failure.
- **SM-C2 — Adoption via demos, not real use.** Star/fork counts must not be inflated by marketing while SM-2/SM-3 stagnate.

---

## Strategic Note

All four objectives belong to the **Developer Adopter** (Devin). The Buyer (Bea) and Owner (Owen) have **no business goal of their own** — they exist to make SM-1 and SM-3 *true and visible*. This is correct and intentional: DX is the product, so the buyer/owner surfaces are the *proof surface* Devin evaluates, not separate markets. Every design decision should ask: *"Does this make Devin trust the skeleton faster, or prove its correctness more visibly?"*

---

← Back to [Trigger Map](00-trigger-map.md) · Next: [Feature Impact Analysis](feature-impact-analysis.md)
