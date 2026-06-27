# 03: Bea's Tracked Delivery

**Project:** Telegram Store Front
**Created:** 2026-06-26
**Method:** Whiteport Design Studio (WDS)
**Maps to:** PRD UJ-3

---

## Transaction (Q1)

**What this scenario covers:**
Buy a physical good with hosted card checkout — safely reserved against oversell — and watch it travel from *Paid* to *Delivered* with live tracking.

---

## Business Goal (Q2)

**Goal:** Provable correctness (no oversell, exactly-once) + buyer reassurance
**Objective:** SM-3 (reservation prevents oversell; payment confirms exactly once under webhook retries).

---

## User & Situation (Q3)

**Persona:** Bea the Buyer (SERVED-THROUGH)
**Situation:** Bea wants a physical item from the shop — there's one unit left. She's on her phone and cares about knowing where her order is after she pays.

---

## Driving Forces (Q4)

**Hope:** Grab the last unit, pay safely, and see exactly where it is until it arrives. *(B+3)*
**Worry:** Paying and losing track of the order — or the item being gone after she's charged. *(B−2, B−1)*

---

## Device & Starting Point (Q5 + Q6)

**Device:** Mobile (Telegram iOS/Android)
**Entry:** Continues from browsing the storefront (scenario 02 pages) into a physical product; adds it to her cart.

---

## Best Outcome (Q7)

**User Success:**
The unit is reserved at checkout so no one else can grab it; Bea pays via hosted card and returns to the Mini App; the tracker advances Paid → Preparing → Dispatched → Delivered, ending with a proof-of-delivery photo.

**Business Success:**
A physical sale completed with zero oversell and exactly-once payment even under a double-fired webhook (SM-3) — the correctness story made visible to a buyer.

---

## Shortest Path (Q8)

1. **Cart** — single-rail cart (physical only); live totals; proceeds to checkout. A Reservation is placed per line before payment opens.
2. **Physical Checkout** — enters shipping address; sees priced total incl. delivery fee from the Provider Pack; pays in the hosted card surface (card data never touches the skeleton).
3. **Order Tracking** — returns to the Mini App; live status stepper + event timeline; "Track delivery" link; ends at *Delivered* with a proof-of-delivery photo. ✓

---

## Trigger Map Connections

**Persona:** Bea the Buyer (SERVED-THROUGH)

**Driving Forces Addressed:**
- ✅ **Want:** B+3 see where my order is, live
- ❌ **Fear:** B−2 lose track of an order · B−1 pay & get nothing

**Business Goal:** SM-3 — no oversell + exactly-once under webhook retry — Objective 3.

---

## Scenario Steps

| Step | Folder | Purpose | Exit Action |
|------|--------|---------|-------------|
| 3.1 | `3.1-cart/` | Single-rail cart, reservation placed | Proceeds to checkout |
| 3.2 | `3.2-physical-checkout/` | Address + delivery fee + hosted card pay | Returns to Mini App after pay |
| 3.3 | `3.3-order-tracking/` | Live stepper + timeline → Delivered + POD photo ✓ | Scenario success |

**First step** (3.1) includes full entry context (Q3 + Q4 + Q5 + Q6).
**On-step interactions:** reservation-hold messaging on 3.1; reactive status advance on 3.3 (no refresh).
