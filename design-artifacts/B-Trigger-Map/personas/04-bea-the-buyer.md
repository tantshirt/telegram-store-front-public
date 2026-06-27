# Bea the Buyer — Served-Through Persona

> SERVED-THROUGH target — the Buyer whose smooth, correct purchase is the payoff that proves the skeleton works.

**Priority:** SERVED-THROUGH 🥉
**Role in Flywheel:** Buys inside Telegram; her flawless purchase-to-delivery experience is the visible proof of correctness.
**Created:** 2026-06-26

← Back to [Trigger Map](../00-trigger-map.md)

---

## Profile Summary

**Bea is shopping inside Telegram, on her phone, mid-conversation.** She tapped into a creator's or merchant's shop from a chat and wants the thing — a digital template, or a physical item — without leaving the app, without making an account, and without wondering whether her money actually bought anything. For digital goods she pays with Stars; for physical, a hosted card checkout. Then she wants to *see where her order is.*

She matters because **her happy path is the demo.** SM-1 is literally "a developer reaches *Bea's* Stars payment." If Bea's checkout is smooth and her post-purchase experience is reassuring, Devin's correctness story is proven in the most visible possible way.

---

## Visual Representation

**Image Generation Prompt:**
"Photorealistic photo of a 26-year-old person holding a phone on a couch, Telegram open with a small product page and a native payment sheet, relaxed and pleased expression, warm indoor light, shallow depth of field, 4K."

---

## Current Situation

**The Daily Reality:**
- Discovers a product inside a Telegram chat; opens the Mini App storefront.
- Browses, opens a product, taps the MainButton to pay — Stars (digital) or card (physical).
- For physical goods, enters a shipping address and then wants live tracking.

**The Gap:** She wants the whole thing to feel native, instant, and *safe* — no detour to a sketchy site, no signup, and no silence after paying.

---

## Psychological Profile

**Core Identity:** Mobile-native consumer with low patience for friction and a healthy wariness about paying online. Reassurance and immediacy win her trust.

**Work Style:** Fast, in-the-moment, phone-first. Abandons anything that feels slow, unfamiliar, or sketchy.

---

## Driving Forces

### ✅ Positive Drivers (What She Wants)

**1. Pay without leaving Telegram (B+1)** — native, in-chat.
- **Skeleton Promise:** Native Stars invoice for digital; hosted card checkout for physical; MainButton as the CTA (FR-7, FR-8, NFR-6).

**2. Instant digital access (B+2)** — get the goods the moment payment confirms.
- **Skeleton Promise:** Revocable access grant issued on confirmed payment; re-openable from her order view (FR-13).

**3. See where my order is, live (B+3)** — a real tracker, not silence.
- **Skeleton Promise:** Live tracking screen — status stepper, event timeline, courier link or pickup code, proof-of-delivery photo — reactive, no refresh (FR-14).

**4. Zero signup friction (B+4)** — no account, no password.
- **Skeleton Promise:** Transparent Telegram `initData` auth — no signup, no login (FR-1).

### ❌ Negative Drivers (What She Fears)

**1. Pay and get nothing (B−1)** — *(mirrors Devin's D−1 from the buying end)*
- **Skeleton Answer:** Fulfill only on terminal payment success, exactly once; confirmation DM with an order number reliably delivered via the outbox (FR-10, FR-11, FR-12, FR-19).

**2. Lose track of an order (B−2)**
- **Skeleton Answer:** Human-readable order number everywhere (DM, tracking, `/paysupport`); live tracker (FR-11, FR-14).

**3. Bounced to a sketchy external site (B−3)**
- **Skeleton Answer:** Payment stays in Telegram's native UI for Stars; the only redirect is the PCI-hosted card surface — by design, never an unknown site (FR-7, FR-8, §10).

**4. No help / no refund path (B−4)**
- **Skeleton Answer:** Mandatory `/paysupport` lists her recent orders + refund guidance; owner-initiated refunds post to the original rail and notify her (FR-8, FR-17).

---

## Role in the Strategic Triangle

Bea is the end of the loop and its payoff: Devin ships → Owen fulfills → **Bea's correct, reassuring purchase is the evidence** that flows back to justify Devin's trust. Her experience is the most *visible* expression of the skeleton's correctness — which is exactly why SM-1 is defined as reaching her Stars payment.

---

## Impact on Business Goals
- **SM-1** is defined as reaching *Bea's* Stars payment on a fresh clone.
- **SM-3** correctness guarantees are what make her B−1/B−2 fears unfounded.

---

## Related Documents
- **[00-trigger-map.md](../00-trigger-map.md)** — visual overview
- **[02-devin-the-diligent.md](02-devin-the-diligent.md)** — primary persona
- **[03-owen-the-operator.md](03-owen-the-operator.md)** — owner persona

← Back to [Trigger Map](../00-trigger-map.md)
