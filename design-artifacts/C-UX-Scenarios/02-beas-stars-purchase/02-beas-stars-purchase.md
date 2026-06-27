# 02: Bea's Stars Purchase

**Project:** Telegram Store Front
**Created:** 2026-06-26
**Method:** Whiteport Design Studio (WDS)
**Maps to:** PRD UJ-2

---

## Transaction (Q1)

**What this scenario covers:**
Buy a digital good with Telegram Stars without ever leaving the chat — and get instant, re-openable access.

---

## Business Goal (Q2)

**Goal:** Trust through speed + provable correctness
**Objective:** SM-1 (this is the buyer half of the proof path), SM-3 (exactly-once fulfillment, no double-charge).

---

## User & Situation (Q3)

**Persona:** Bea the Buyer (SERVED-THROUGH)
**Situation:** Bea is in a creator's Telegram chat on her phone and wants a downloadable template the creator just mentioned. She wants it now, without a detour or a signup.

---

## Driving Forces (Q4)

**Hope:** Pay in a couple of taps inside Telegram and get the file immediately. *(B+1, B+2)*
**Worry:** Paying and getting nothing — or being bounced to a sketchy external site. *(B−1, B−3)*

---

## Device & Starting Point (Q5 + Q6)

**Device:** Mobile (Telegram iOS/Android)
**Entry:** Taps the shop's Mini App button from the creator's chat; authenticated transparently via `initData` — no login.

---

## Best Outcome (Q7)

**User Success:**
Bea pays with Stars in the native UI, instantly receives a revocable access grant to the digital good, gets a confirmation DM with order number, and can re-open the grant later from her orders.

**Business Success:**
A completed Stars sale, fulfilled exactly once (SM-3), with a reliably-delivered confirmation (FR-19) — the visible payoff that proves SM-1's payment path.

---

## Shortest Path (Q8)

1. **Storefront** — browses active products (reactive list, in-Shop currency); can text-search. Taps a product.
2. **Product Detail** — sees description, images, variants with live availability. Taps the MainButton to buy.
3. **Stars Checkout** — native Stars invoice opens (signed payload); confirms payment; fulfilled only on `successful_payment`, exactly once.
4. **Order Confirmation** — receipt with line items + order number `#1042`; confirmation DM enqueued via the outbox.
5. **Digital Access** — the access grant is active; she opens/downloads the good immediately.
6. **My Orders / Help** — order shows completed; she can re-open the grant, and `/paysupport` lists recent orders + refund guidance. ✓

---

## Trigger Map Connections

**Persona:** Bea the Buyer (SERVED-THROUGH)

**Driving Forces Addressed:**
- ✅ **Want:** B+1 pay without leaving Telegram · B+2 instant digital access · B+4 zero signup
- ❌ **Fear:** B−1 pay & get nothing · B−3 sketchy external site

**Business Goal:** SM-1 proof path, SM-3 exactly-once fulfillment — Objectives 1 & 3.

---

## Scenario Steps

| Step | Folder | Purpose | Exit Action |
|------|--------|---------|-------------|
| 2.1 | `2.1-storefront/` | Browse/search active catalog | Taps a product |
| 2.2 | `2.2-product-detail/` | Product, variants, live availability | Taps MainButton to buy |
| 2.3 | `2.3-stars-checkout/` | Native Stars invoice, confirm pay | `successful_payment` returns |
| 2.4 | `2.4-order-confirmation/` | Receipt + order number + DM | Views the digital good |
| 2.5 | `2.5-digital-access/` | Active access grant; open/download | Goes to order history |
| 2.6 | `2.6-my-orders-and-help/` | Order list, re-open grant, `/paysupport` ✓ | Scenario success |

**First step** (2.1) includes full entry context (Q3 + Q4 + Q5 + Q6).
**On-step interactions:** text-search and reactive availability updates documented within 2.1; variant selection within 2.2.
