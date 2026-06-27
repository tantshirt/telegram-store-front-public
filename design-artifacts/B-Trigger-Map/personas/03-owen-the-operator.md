# Owen the Operator — Served-Through Persona

> SERVED-THROUGH target — the Owner whose dashboard experience is what Devin evaluates and ships to clients.

**Priority:** SERVED-THROUGH 🥈
**Role in Flywheel:** Runs the single Shop; his smooth operation is proof the skeleton is shippable, not a demo.
**Created:** 2026-06-26

← Back to [Trigger Map](../00-trigger-map.md)

---

## Profile Summary

**Owen runs one Telegram shop from the Owner Dashboard inside the Mini App.** He might be Devin's client, or Devin himself wearing the operator hat. He checks the fulfillment queue on his phone between other tasks, attaches tracking, advances shipments, and occasionally issues a refund. He is not technical about the internals — he just needs the operating surface to be fast, unambiguous, and trustworthy.

He matters because **his experience is part of what Devin is evaluating.** If Owen's dashboard is fiddly, ambiguous, or unreliable, Devin can't ship it — so Owen's needs shape the owner-facing design even though Owen never chooses the product.

---

## Visual Representation

**Image Generation Prompt:**
"Photorealistic photo of a 38-year-old small-shop owner checking a phone in a small back-room/stockroom, a few parcels on a table, calm focused expression, natural daylight, shallow depth of field, 4K."

---

## Current Situation

**The Daily Reality:**
- Opens the fulfillment queue (oldest paid physical order first), grabs the next parcel, ships it.
- Attaches tracking — pastes a courier link or picks a carrier preset + number.
- Advances status (Dispatched → Delivered, sometimes with a proof photo).
- Now and then, a buyer needs a refund.

**The Gap:** He needs to do all this in a few taps, on a phone, without second-guessing whether an action was applied, whether the buyer was notified, or what his real take-home is.

---

## Psychological Profile

**Core Identity:** Practical operator. Wants tools that get out of the way. Trusts a system that confirms clearly and keeps an honest record.

**Work Style:** Quick, mobile, interruptible. Values unambiguous states and reversible-feeling actions backed by a clear audit trail.

---

## Driving Forces

### ✅ Positive Drivers (What He Wants)

**1. Clear the queue fast (O+1)** — oldest paid order first, obvious next action.
- **Skeleton Promise:** Fulfillment queue lists paid physical orders, oldest first (FR-15).

**2. Attach tracking in two taps (O+2)** — paste a link or pick a preset.
- **Skeleton Promise:** Paste-a-link *or* carrier-preset + number, with the carrier logo shown to the buyer (FR-15).

**3. Refund cleanly (O+3)** — to the original rail, no double-refund.
- **Skeleton Promise:** Idempotent owner-initiated refund on the original rail; digital grants revoked on refund (FR-17/FR-13).

**4. See net-of-fee take honestly (O+4)** — never gross numbers that overstate income.
- **Skeleton Promise:** Owner-facing Stars amounts shown **net** of Telegram's IAP fee; ~21-day Fragment hold disclosed (FR-17, §10).

### ❌ Negative Drivers (What He Fears)

**1. Double-refund or accidental oversell (O−1)** — *(mirrors Devin's D−1/D−2 from the operating end)*
- **Skeleton Answer:** Idempotent refunds (FR-17); reservations + derived order status prevent overselling and illegal state jumps (FR-9, FR-16).

**2. A buyer who never got notified (O−2)**
- **Skeleton Answer:** Transactional Notification Outbox with retry; failed messages surface on his dashboard, never fire-and-forget (FR-19).

**3. Order state he can't trust or audit (O−3)**
- **Skeleton Answer:** Order Status *derived* from shipment state (never hand-set), strict state machine, and an audit log entry for every sensitive action (FR-16, FR-18, NFR-5).

---

## Role in the Strategic Triangle

Owen sits between Devin (who deploys the skeleton) and Bea (whom he fulfills for). **His reliable operation is the middle link of the proof loop:** Devin ships it → Owen runs it smoothly → Bea gets her order → that smoothness is Devin's evidence. If Owen struggles, the loop breaks at the middle and Devin won't adopt.

---

## Impact on Business Goals
- Supports **SM-3 (correctness)** — his refund/dispatch actions are exactly the mutations the suite stress-tests.
- Supports **SM-4 (adoption)** — a credible owner surface is what makes Devin willing to ship to clients.

---

## Related Documents
- **[00-trigger-map.md](../00-trigger-map.md)** — visual overview
- **[02-devin-the-diligent.md](02-devin-the-diligent.md)** — primary persona
- **[04-bea-the-buyer.md](04-bea-the-buyer.md)** — buyer persona

← Back to [Trigger Map](../00-trigger-map.md)
