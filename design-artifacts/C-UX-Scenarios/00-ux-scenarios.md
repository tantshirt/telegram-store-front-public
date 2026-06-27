# UX Scenarios: Telegram Store Front

> Scenario outlines connecting Trigger Map personas to concrete user journeys — linear sunshine paths that expose every page for design.

**Created:** 2026-06-26
**Author:** Dre with Saga (WDS)
**Method:** Whiteport Design Studio (WDS)
**Maps to:** PRD user journeys UJ-1…UJ-4 + FR-18 catalog setup

---

## Scenario Summary

| ID | Scenario | Persona | Steps | Priority | Status |
|----|----------|---------|-------|----------|--------|
| 01 | [Devin's Store Before Lunch](01-devins-store-before-lunch/01-devins-store-before-lunch.md) | Devin (Developer Adopter) | 4 | ⭐ P1 | ✅ Outlined |
| 02 | [Bea's Stars Purchase](02-beas-stars-purchase/02-beas-stars-purchase.md) | Bea (Buyer) | 6 | ⭐ P1 | ✅ Outlined |
| 03 | [Bea's Tracked Delivery](03-beas-tracked-delivery/03-beas-tracked-delivery.md) | Bea (Buyer) | 3 | ⭐ P1 | ✅ Outlined |
| 04 | [Owen Fulfills and Refunds](04-owen-fulfills-and-refunds/04-owen-fulfills-and-refunds.md) | Owen (Owner) | 6 | ⭐ P1 | ✅ Outlined |
| 05 | [Owen Stocks the Shop](05-owen-stocks-the-shop/05-owen-stocks-the-shop.md) | Owen (Owner) | 2 | P2 | ✅ Outlined |

**Total: 5 scenarios · 21 page-steps**

---

## Scenarios

### [01: Devin's Store Before Lunch](01-devins-store-before-lunch/01-devins-store-before-lunch.md)
**Persona:** Devin the Diligent — D+1 trust earned fast / D−4 wasted evaluation time
**Pages:** Dev Setup & Seed · First-Run Storefront · First Stars Payment · Payment Confirmed (Proof)
**User Value:** Proof the skeleton works, on his machine, in <30 min.
**Business Value:** SM-1 (≤30-min), SM-2 (fresh-clone success) — the headline.

---

### [02: Bea's Stars Purchase](02-beas-stars-purchase/02-beas-stars-purchase.md)
**Persona:** Bea the Buyer — B+1 pay in-Telegram, B+2 instant access / B−1 pay & get nothing
**Pages:** Storefront · Product Detail · Stars Checkout · Order Confirmation · Digital Access · My Orders & Help
**User Value:** A digital good, paid in-chat, delivered instantly and re-openable.
**Business Value:** SM-1 proof path, SM-3 exactly-once fulfillment.

---

### [03: Bea's Tracked Delivery](03-beas-tracked-delivery/03-beas-tracked-delivery.md)
**Persona:** Bea the Buyer — B+3 see where my order is / B−2 lose track, B−1 pay & get nothing
**Pages:** Cart · Physical Checkout · Order Tracking
**User Value:** A physical item bought safely (no oversell) and watched to the door.
**Business Value:** SM-3 — no oversell + exactly-once under webhook retry.

---

### [04: Owen Fulfills and Refunds](04-owen-fulfills-and-refunds/04-owen-fulfills-and-refunds.md)
**Persona:** Owen the Operator — O+1 clear queue, O+3 refund cleanly / O−1 double-refund, O−2 buyer not notified
**Pages:** Owner Auth · Dashboard Home · Fulfillment Queue · Dispatch & Tracking · Order Detail & Refund · Audit & Outbox
**User Value:** Ship and refund in a few taps, certain it applied and the buyer was told.
**Business Value:** SM-3 correctness + NFR-5 auditability; a credible owner surface.

---

### [05: Owen Stocks the Shop](05-owen-stocks-the-shop/05-owen-stocks-the-shop.md)
**Persona:** Owen the Operator — O+1 operate easily / O−3 untrustworthy state
**Pages:** Catalog Management · Product Editor
**User Value:** A live catalog from scratch, with audited edits.
**Business Value:** SM-4 adoption — the owner surface already works.

---

## Page Coverage Matrix

| Page (home step) | Scenario | Purpose in Flow |
|------|----------|----------------|
| 1.1 Dev Setup & Seed | 01 | Clone → configure → seed Hello-Store |
| 1.2 First-Run Storefront | 01 | Seeded store renders; initData validates |
| 1.3 First Stars Payment | 01 | Native Stars purchase of seeded good |
| 1.4 Payment Confirmed (Proof) | 01 | Order + DM — proof it works |
| 2.1 Storefront | 02 | Browse/search active catalog |
| 2.2 Product Detail | 02 | Variants + live availability |
| 2.3 Stars Checkout | 02 | Native Stars invoice, exactly-once |
| 2.4 Order Confirmation | 02 | Receipt + order number + DM |
| 2.5 Digital Access | 02 | Active access grant; open/download |
| 2.6 My Orders & Help | 02 | Order list, re-open grant, /paysupport |
| 3.1 Cart | 03 | Single-rail cart, reservation placed |
| 3.2 Physical Checkout | 03 | Address + delivery fee + hosted card |
| 3.3 Order Tracking | 03 | Live stepper → Delivered + POD photo |
| 4.1 Owner Auth | 04 | Passcode + TOTP gate |
| 4.2 Dashboard Home | 04 | Order list/filter, net figures, outbox health |
| 4.3 Fulfillment Queue | 04 | Paid physical orders, oldest first |
| 4.4 Dispatch & Tracking | 04 | Attach tracking, advance shipment |
| 4.5 Order Detail & Refund | 04 | Idempotent refund on original rail |
| 4.6 Audit & Outbox | 04 | Audit log + failed-notification retry |
| 5.1 Catalog Management | 05 | Product list, active/inactive |
| 5.2 Product Editor | 05 | Create/edit variants, images, activate |

**Coverage:** 21/21 page-steps assigned. Shared buyer pages owned by 02/03; scenario 01 traverses them via first-run-specific states (no page-home repetition).

---

## Next Phase

These scenario outlines feed into **Phase 4: UX Design**, where each page gets:
- Detailed page specifications
- Wireframe sketches (in each page's `Sketches/` folder)
- Component definitions (feeding Phase 5 Design System)
- Interaction details

**Recommended Phase 4 order** (from feature-impact build priority): 01 → 02 → 03 → 04 → 05 — i.e. prove the SM-1 path first, then the correctness surfaces, then the owner loop.

---

_Generated with Whiteport Design Studio framework_
