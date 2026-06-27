# 01: Devin's Store Before Lunch

**Project:** Telegram Store Front
**Created:** 2026-06-26
**Method:** Whiteport Design Studio (WDS)
**Maps to:** PRD UJ-1 · Headline metric SM-1

---

## Transaction (Q1)

**What this scenario covers:**
Take a fresh `git clone` all the way to a **real Telegram Stars payment** on the seeded Hello-Store — proving the skeleton works end-to-end before investing in it.

---

## Business Goal (Q2)

**Goal:** Trust through speed (the headline)
**Objective:** SM-1 — median `git clone` → live Stars payment ≤ 30 min; SM-2 — ≥90% fresh-clone success.

---

## User & Situation (Q3)

**Persona:** Devin the Diligent (PRIMARY — Developer Adopter)
**Situation:** Devin, a freelance dev evaluating the skeleton for a client, sits down with a fresh clone and the README. He has 30 minutes before he decides whether this is worth his weekend.

---

## Driving Forces (Q4)

**Hope:** See a real Stars payment work on his own machine, fast, so he can trust the foundation. *(D+1)*
**Worry:** Sinking an afternoon into setup and never reaching a working payment — proof it's just another throwaway demo. *(D−4, D−3)*

---

## Device & Starting Point (Q5 + Q6)

**Device:** Desktop (terminal + browser for setup) → Mobile/Desktop Telegram client (to test the Mini App)
**Entry:** A fresh `git clone` and the README's quick-start — `.env.example` → `.env`, a BotFather token, `convex dev` + Next.js + a dev tunnel, then seed the Hello-Store.

---

## Best Outcome (Q7)

**User Success:**
Devin buys the seeded digital product with real Stars, sees the order recorded with a human-readable order number, and gets the confirmation DM — on a fresh clone, in under 30 minutes, with no source edits.

**Business Success:**
SM-1 satisfied (≤30 min), SM-2 reinforced (clean-run success); Devin's D−1/D−4 fears dissolved → he advances to swapping in the client's catalog (start of adoption, SM-4).

---

## Shortest Path (Q8)

1. **Dev Setup & Seed** — follows the README: copies env, pastes a BotFather token, runs backend + frontend + tunnel, seeds the Hello-Store. Fail-fast on missing required secret; troubleshooting names the cause if `initData` fails.
2. **First-Run Storefront** — opens the Mini App from the bot; the seeded Hello-Store renders; `initData` validates transparently — *it's alive.*
3. **First Stars Payment** — opens the seeded digital product, taps the MainButton, completes the native Stars purchase UI.
4. **Payment Confirmed (Proof)** — order recorded with order number `#1001`, confirmation DM arrives. *Real money moved, in-Telegram, on a fresh clone.* ✓

---

## Trigger Map Connections

**Persona:** Devin the Diligent (PRIMARY)

**Driving Forces Addressed:**
- ✅ **Want:** D+1 trust earned fast · D+2 start production-shaped
- ❌ **Fear:** D−4 wasted evaluation time · D−3 throwaway demo

**Business Goal:** SM-1 (≤30-min time-to-payment), SM-2 (fresh-clone success) — Objectives 1 & 2.

---

## Scenario Steps

| Step | Folder | Purpose | Exit Action |
|------|--------|---------|-------------|
| 1.1 | `1.1-dev-setup-and-seed/` | Clone → configure → run → seed Hello-Store | Mini App URL set in BotFather; opens the bot |
| 1.2 | `1.2-first-run-storefront/` | Seeded storefront renders; `initData` validates | Taps the seeded digital product |
| 1.3 | `1.3-first-stars-payment/` | Native Stars purchase of the seeded good | Confirms the Stars payment |
| 1.4 | `1.4-payment-confirmed-proof/` | Order recorded + confirmation DM — proof it works ✓ | Scenario success → swaps in real catalog |

**First step** (1.1) includes full entry context (Q3 + Q4 + Q5 + Q6).
**On-step interactions:** `initData`-failure troubleshooting (bad token / stale clock / rotated tunnel) documented within 1.1–1.2 as storyboard items.
