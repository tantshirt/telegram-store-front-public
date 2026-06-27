# 04: Owen Fulfills and Refunds

**Project:** Telegram Store Front
**Created:** 2026-06-26
**Method:** Whiteport Design Studio (WDS)
**Maps to:** PRD UJ-4

---

## Transaction (Q1)

**What this scenario covers:**
Run the shop from the Owner Dashboard — clear the fulfillment queue, attach tracking, advance a shipment, and issue a clean refund when needed — with every action audited and the buyer reliably notified.

---

## Business Goal (Q2)

**Goal:** Provable correctness + a credible owner surface
**Objective:** SM-3 (idempotent refunds, derived status, no illegal transitions); NFR-5 auditability; FR-19 reliable notification.

---

## User & Situation (Q3)

**Persona:** Owen the Operator (SERVED-THROUGH — Owner)
**Situation:** Owen checks the shop on his phone between other work. There are paid physical orders waiting to ship, and one buyer has asked for a refund.

---

## Driving Forces (Q4)

**Hope:** Clear the oldest paid order and refund cleanly in a few taps, sure it actually applied. *(O+1, O+3)*
**Worry:** Accidentally double-refunding or overselling — or a buyer never getting notified. *(O−1, O−2)*

---

## Device & Starting Point (Q5 + Q6)

**Device:** Mobile (Telegram Mini App, gated owner surface)
**Entry:** Opens the Owner Dashboard inside the Mini App; authenticates with passcode + TOTP.

---

## Best Outcome (Q7)

**User Success:**
Owen ships the oldest paid order by attaching tracking and bumping status to Dispatched (later Delivered with a photo); issues a refund on the original rail that posts once and flips the order to *refunded*. Every action appends to the timeline, notifies the buyer, and is written to the audit log. Stars amounts shown net of fee.

**Business Success:**
Fulfillment and refunds executed with idempotent correctness (SM-3) and a complete audit trail (NFR-5) — the owner surface Devin needs to trust before shipping to a client.

---

## Shortest Path (Q8)

1. **Owner Auth** — passcode + TOTP; failed auth grants no access.
2. **Dashboard Home** — overview of orders (list/filter), net-of-fee figures, outbox health at a glance.
3. **Fulfillment Queue** — paid physical orders, oldest first; opens the next one.
4. **Dispatch & Tracking** — attaches tracking (paste link OR carrier preset + number), bumps status Dispatched → Delivered (+ proof photo); each update notifies the buyer.
5. **Order Detail & Refund** — for the refund request, issues a refund on the original rail; idempotent, net-of-fee, order flips to *refunded*, buyer notified.
6. **Audit & Outbox** — every sensitive action is in the audit log; any failed notification is surfaced for retry. ✓

---

## Trigger Map Connections

**Persona:** Owen the Operator (SERVED-THROUGH)

**Driving Forces Addressed:**
- ✅ **Want:** O+1 clear the queue fast · O+3 refund cleanly · O+4 honest net-of-fee
- ❌ **Fear:** O−1 double-refund / oversell · O−2 buyer never notified · O−3 unauditable state

**Business Goal:** SM-3 correctness + NFR-5 auditability — Objective 3.

---

## Scenario Steps

| Step | Folder | Purpose | Exit Action |
|------|--------|---------|-------------|
| 4.1 | `4.1-owner-auth/` | Passcode + TOTP gate | Authenticates → dashboard |
| 4.2 | `4.2-dashboard-home/` | Order list/filter, net figures, outbox health | Opens the fulfillment queue |
| 4.3 | `4.3-fulfillment-queue/` | Paid physical orders, oldest first | Opens next order |
| 4.4 | `4.4-dispatch-and-tracking/` | Attach tracking, advance shipment status | Moves to a refund request |
| 4.5 | `4.5-order-detail-and-refund/` | Idempotent refund on original rail | Confirms refund |
| 4.6 | `4.6-audit-and-outbox/` | Audit log + failed-notification retry ✓ | Scenario success |

**First step** (4.1) includes full entry context (Q3 + Q4 + Q5 + Q6).
**On-step interactions:** carrier-preset vs paste-link choice on 4.4; illegal-transition rejection messaging on 4.4; net-of-fee disclosure on 4.5.
