# Devin the Diligent — Primary Persona

> PRIMARY target — the Developer Adopter whose decision to trust and adopt drives every business objective.

**Priority:** PRIMARY 🥇
**Role in Flywheel:** Clones → trusts → ships to clients/self → stars, forks, contributes a Provider Pack → becomes the reference's advocate
**Created:** 2026-06-26

← Back to [Trigger Map](../00-trigger-map.md)

---

## Profile Summary

**Devin is an indie developer (or one-person studio / freelancer) who builds web things for clients and himself, and has just heard there's an open-source skeleton for Telegram storefronts.** He's at his terminal with the README open, deciding whether this is worth a weekend. He's competent and skeptical — he's been burned by "production-ready" repos that turned out to be demos, and he knows that anything touching *real money* is where bugs get expensive and public. He won't trust claims; he'll trust a working Stars payment on his own machine.

He matters because **he is the only customer with a decision to make.** The product lives or dies on whether Devin clones it, reaches a payment fast, believes the correctness story, and tells other developers. Every objective (SM-1…4) is a measurement of Devin's behavior.

---

## Visual Representation

**Image Generation Prompt:**
"Photorealistic candid photo of a 29-year-old developer at a home-office desk at night, hoodie, two monitors showing a terminal and a phone running Telegram with a small storefront, focused and slightly skeptical expression, warm desk lamp + cool screen glow, shallow depth of field, 4K."

---

## Background

**Current Role:** Independent developer / freelancer. Sometimes builds for clients, sometimes his own side-projects. Comfortable with JavaScript/TypeScript, React/Next.js, deploying to Vercel, wiring up webhooks.

**Technical Background:** Mid-to-senior. Can read a schema, set env vars, run a dev tunnel, debug a webhook. Doesn't want to *become* a payments expert — he wants the payments expertise baked in.

**How he got here:** A client (or his own idea) needs to sell something inside Telegram. He looked at no-code builders (too limited, not ownable) and at building from scratch (too risky around money). He's hoping an OSS skeleton is the third option.

---

## Current Situation

### Professional Reality

**The Daily Struggle:**
- Every commerce build re-solves the same hard problems: idempotent payments, inventory races, auth, notifications.
- "Production-ready" open-source repos often aren't — he's lost weekends discovering that.
- Real money means real stakes: a double-charge is a refund, an angry buyer, and a reputation hit.

**Skills & Tools:** Next.js, React, Tailwind, TypeScript, Vercel; comfortable with BotFather, env config, tunnels; *not* a payments/PCI specialist.

**The Gap:** He needs a foundation that has already gotten the money-correctness right, that he can *verify quickly*, *extend without forking*, and *keep upgrading* — and that he can hand to a client as a working base, not a demo.

---

## Psychological Profile

**Core Identity:** Pragmatic craftsman. Takes pride in shipping things that don't break. Distrusts hype; trusts evidence and clean code.

**Work Style:** Evaluates fast and concretely — clones, runs, pokes the edges. Decides with his hands, not with a feature list. Values clarity (good README, clear errors) as a signal of underlying quality.

---

## Driving Forces

### ✅ Top Positive Drivers (What He Wants)

**1. Trust earned fast (D+1)**
- See a real Stars payment on a fresh clone in minutes — proof before investment.
- **Skeleton Promise:** The Hello-Store + tiered secrets (FR-21) take him to a paid order in ≤30 min, no source edits.

**2. Start production-shaped (D+2)**
- The correctness that bites in production is already handled.
- **Skeleton Promise:** Exactly-once fulfillment (FR-10), anti-oversell reservations (FR-9), validated auth (FR-1), transactional outbox (FR-19), audited mutations (FR-18) — built in, testable (SM-3).

**3. Extend without forking (D+3)**
- Swap currency/couriers/tax, add a product type, through clean seams.
- **Skeleton Promise:** The Provider Pack interface (FR-22) ships *two* packs (generic + SEA) to prove the seam; product types drive Rail routing without rewriting checkout.

**4. Hand a client something real (D+4)**
- The owner + buyer surfaces already work; he looks good shipping it.
- **Skeleton Promise:** Owen's dashboard (catalog, dispatch, refunds) and Bea's checkout work on day one — with §10.1 telling him exactly what to harden first.

**5. Stay upgradeable (D+5)**
- Pull upstream fixes instead of being stranded on a fork.
- **Skeleton Promise:** Semver, documented upgrade path, migrations safe against live Order/Payment data, `SECURITY.md` (§9).

### ❌ Top Negative Drivers (What He Fears) — the engine

**1. A money bug in production (D−1)**
- Double-charge, double-fulfill, or a lost payment — public, with real money.
- **Skeleton Answer:** Idempotency key `<rail>:<externalId>`, order-level paid guard, single transactional paying mutation, webhook authenticity (NFR-10), money-moving reliability (NFR-11). Proven by SM-3.

**2. Overselling the last unit (D−2)**
- Two buyers, one unit, both charged.
- **Skeleton Answer:** Reservations covering the open payment window; fail-safe auto-refund if stock is gone (FR-9); SM-3 proves zero oversell under concurrency.

**3. The throwaway demo (D−3)**
- Adopt it, then find it collapses past the happy path and he rewrites everything.
- **Skeleton Answer:** Production-*shaped* core with explicit §10.1 production-readiness boundary — honest about what's done vs. what he must harden, so there are no nasty surprises.

**4. Wasted evaluation time (D−4)**
- A day on setup and never even a working payment.
- **Skeleton Answer:** ≤30-min DX budget (NFR-9/SM-1), fail-fast on missing required secrets (NFR-7), a troubleshooting section naming the exact common causes (bad token, stale clock, rotated tunnel).

**5. Fork-lock & abandonment (D−5)**
- Customize and can't upgrade; or the project dies and he's alone with payment code.
- **Skeleton Answer:** Provider-Pack extension model (don't fork), OSS lifecycle contracts (§9), MIT license, dependency-pinning policy for security-critical libs.

---

## The Transformation Journey

### BEFORE Telegram Store Front
**Emotional State:** 😰 anxious about money bugs · 🤨 skeptical of "production-ready" claims · 😤 tired of re-solving the same problems · 📦 "every store build starts from zero."
**Daily Reality:** Hand-rolling idempotency and inventory locks; debugging webhook double-fires in production; explaining to a client why an order double-charged.
**Self-Perception:** Capable, but exposed every time money is involved.

### AFTER Telegram Store Front
**Emotional State:** 🎯 confident the hard parts are handled · 🚀 productive (clone → payment in minutes) · 💪 trusts it because he *watched it work* · ⭐ "I start production-shaped."
**Daily Reality:** Clones, configures, takes a real Stars payment before lunch; swaps in the client's catalog and a Provider Pack; ships a working base and a clear hardening checklist.
**Self-Perception:** The developer who ships correct Telegram commerce without becoming a payments expert.

---

## Role in the Strategic Triangle

```
DEVIN (Developer Adopter)
clones, configures, trusts, deploys
      │
      │ ships a working store to / for
      ▼
OWEN (Owner)
runs catalog, dispatch, refunds — and it just works
      │
      │ fulfills orders for
      ▼
BEA (Buyer)
pays in Telegram, gets the goods, tracks delivery
      │
      │ a smooth, correct purchase reflects back as proof that
      └──────────────► DEVIN's skeleton works
                       (loop closes: Owen + Bea's success IS Devin's evidence)
```

**Devin's Role:** He is the hub. Owen and Bea never choose the product — Devin does, on their behalf. Their flawless experience is the evidence that justifies his trust and his advocacy.

---

## Impact on Business Goals

- **SM-1 (≤30-min):** *is* Devin's first-run experience.
- **SM-2 (≥90% success):** *is* Devin's setup reliability.
- **SM-3 (0 correctness failures):** the proof that answers his D−1/D−2 fears.
- **SM-4 (adoption):** Devin starring, forking, deploying, and contributing a Provider Pack.

---

## Success Metrics — Devin becomes an advocate when he:
1. ✅ Reaches a real Stars payment on a fresh clone in under 30 minutes.
2. ✅ Runs (or reads) the correctness suite and sees zero oversell / zero double-charge.
3. ✅ Swaps in a Provider Pack without touching core.
4. ✅ Hands a client a working store + a clear hardening checklist.
5. ✅ Stars the repo / deploys an instance / opens a PR.

---

## Related Documents
- **[00-trigger-map.md](../00-trigger-map.md)** — visual overview
- **[03-owen-the-operator.md](03-owen-the-operator.md)** — Owner persona
- **[04-bea-the-buyer.md](04-bea-the-buyer.md)** — Buyer persona
- **[../feature-impact-analysis.md](../feature-impact-analysis.md)** — feature scoring

← Back to [Trigger Map](../00-trigger-map.md)
