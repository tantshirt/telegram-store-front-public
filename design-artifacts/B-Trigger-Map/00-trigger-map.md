# Trigger Map Poster: Telegram Store Front

> Visual overview connecting business goals to user psychology — the strategic North Star for all design work.

**Created:** 2026-06-26
**Author:** Dre
**Methodology:** Based on Effect Mapping (Balic & Domingues), adapted for WDS with negative driving forces
**Synthesized from:** PRD + spec set + Phase 1 brief

---

## Strategic Documents

This is the visual overview. For detail, see:

- **[01-business-goals.md](01-business-goals.md)** — full vision + SMART objectives
- **[personas/02-devin-the-diligent.md](personas/02-devin-the-diligent.md)** — PRIMARY persona (Developer Adopter)
- **[personas/03-owen-the-operator.md](personas/03-owen-the-operator.md)** — Owner (served-through)
- **[personas/04-bea-the-buyer.md](personas/04-bea-the-buyer.md)** — Buyer (served-through)
- **[feature-impact-analysis.md](feature-impact-analysis.md)** — features scored against personas

---

## Vision

> **Become the open-source reference implementation for *correct*, self-hosted Telegram Mini App commerce** — the skeleton a developer clones to stand up a production-shaped storefront in minutes, instead of rediscovering payment, inventory, and auth landmines the hard way with real money. MIT-licensed.

---

## Business Objectives

### Objective 1 — Trust through speed (headline)
- **Metric:** SM-1 — median `git clone` → live Stars payment
- **Target:** ≤ 30 minutes (developer unfamiliar with the codebase, README only, minimal secrets)

### Objective 2 — Reliable adoption
- **Metric:** SM-2 — fresh-clone success rate
- **Target:** ≥ 90% of ≥10 clean-env attempts reach a paid order with no source edits

### Objective 3 — Correctness you can prove
- **Metric:** SM-3 — correctness test suite (oversell / double-charge / double-fulfill / payment-after-expiry)
- **Target:** 0 failures

### Objective 4 — Ecosystem traction
- **Metric:** SM-4 — GitHub stars, forks, self-reported deployed instances
- **Target:** Tracked over 2 quarters; no hard threshold for v1

**Counter-goals (guardrails):** SM-C1 — never buy setup speed by weakening safety defaults. SM-C2 — never chase vanity adoption while SM-2/SM-3 stagnate.

---

## Target Groups (Prioritized)

### 1. 🥇 Devin the Diligent — Developer Adopter (PRIMARY)
**Priority Reasoning:** The PRD's "singular customer." The only persona with a business goal; the adoption decision rests entirely with him. Every objective is his.

> An indie dev / small studio / freelancer evaluating an OSS skeleton at his terminal, deciding whether to trust it before sinking a weekend in. Technical, skeptical, burned before.

**Key Positive Drivers:** ✅ Trust earned fast (D+1) · ✅ Start production-shaped (D+2) · ✅ Extend without forking (D+3) · ✅ Hand a client something real (D+4) · ✅ Stay upgradeable (D+5)
**Key Negative Drivers:** ❌ A money bug in production (D−1) · ❌ Overselling the last unit (D−2) · ❌ A throwaway demo (D−3) · ❌ Wasted evaluation time (D−4) · ❌ Fork-lock & abandonment (D−5)

### 2. 🥈 Owen the Operator — Owner (SERVED-THROUGH)
**Priority Reasoning:** No standalone goal; his experience is *what Devin evaluates and ships to clients*. His fears mirror Devin's correctness fears from the operating end.

> Runs the single Shop from the dashboard inside Telegram — dispatches, tracks, occasionally refunds, between other work, on his phone.

**Key Positive Drivers:** ✅ Clear the queue fast (O+1) · ✅ Attach tracking in two taps (O+2) · ✅ Refund cleanly (O+3) · ✅ See net-of-fee take honestly (O+4)
**Key Negative Drivers:** ❌ Double-refund / accidental oversell (O−1) · ❌ Buyer never notified (O−2) · ❌ Untrustworthy / unauditable order state (O−3)

### 3. 🥉 Bea the Buyer — Buyer (SERVED-THROUGH)
**Priority Reasoning:** No standalone goal; her happy-path checkout *is* the proof that closes SM-1. Her fears mirror Devin's correctness fears from the buying end.

> Shopping inside Telegram, on her phone, mid-chat. Wants the thing now, no detour, no signup.

**Key Positive Drivers:** ✅ Pay without leaving Telegram (B+1) · ✅ Instant digital access (B+2) · ✅ See where my order is, live (B+3) · ✅ Zero signup friction (B+4)
**Key Negative Drivers:** ❌ Pay and get nothing (B−1) · ❌ Lose track of an order (B−2) · ❌ Bounced to a sketchy external site (B−3) · ❌ No help / no refund path (B−4)

---

## Trigger Map Visualization

```mermaid
%%{init: {'theme':'base', 'themeVariables': { 'fontFamily':'Inter, system-ui, sans-serif', 'fontSize':'14px'}}}%%
flowchart LR
    %% Business Goals (Left)
    BG0["<br/>⏱️ TRUST THROUGH SPEED<br/><br/>SM-1: clone → Stars pay ≤ 30 min<br/>"]
    BG1["<br/>🔁 RELIABLE ADOPTION<br/><br/>SM-2: ≥90% fresh-clone success<br/>"]
    BG2["<br/>🛡️ PROVABLE CORRECTNESS<br/><br/>SM-3: 0 oversell / 0 double-charge<br/>"]
    BG3["<br/>🌱 ECOSYSTEM TRACTION<br/><br/>SM-4: stars, forks, deploys<br/>"]

    %% Central Platform
    PLATFORM["<br/>🛒 TELEGRAM STORE FRONT<br/><br/>Open-source, correctness-first<br/>Mini App storefront skeleton<br/><br/>From 'rediscover the landmines'<br/>to 'start production-shaped'<br/><br/>"]

    %% Target Groups
    TG0["<br/>🥇 DEVIN THE DILIGENT<br/>PRIMARY<br/><br/>Developer Adopter<br/>Evaluating before investing<br/>"]
    TG1["<br/>🥈 OWEN THE OPERATOR<br/>SERVED-THROUGH<br/><br/>Owner — runs the Shop<br/>Dispatch, track, refund<br/>"]
    TG2["<br/>🥉 BEA THE BUYER<br/>SERVED-THROUGH<br/><br/>Buyer — shops in Telegram<br/>Pay, receive, track<br/>"]

    %% Driving Forces
    DF0["<br/>🥇 DEVIN'S DRIVERS<br/><br/>WANTS<br/>✅ Trust earned fast<br/>✅ Start production-shaped<br/>✅ Extend without forking<br/>✅ Stay upgradeable<br/><br/>FEARS<br/>❌ A money bug in production<br/>❌ Overselling the last unit<br/>❌ A throwaway demo<br/>❌ Wasted evaluation time<br/>❌ Fork-lock & abandonment<br/>"]
    DF1["<br/>🥈 OWEN'S DRIVERS<br/><br/>WANTS<br/>✅ Clear the queue fast<br/>✅ Tracking in two taps<br/>✅ Refund cleanly<br/>✅ Honest net-of-fee take<br/><br/>FEARS<br/>❌ Double-refund / oversell<br/>❌ Buyer never notified<br/>❌ Unauditable order state<br/>"]
    DF2["<br/>🥉 BEA'S DRIVERS<br/><br/>WANTS<br/>✅ Pay inside Telegram<br/>✅ Instant digital access<br/>✅ Live order tracking<br/>✅ Zero signup friction<br/><br/>FEARS<br/>❌ Pay and get nothing<br/>❌ Lose track of an order<br/>❌ Sketchy external site<br/>❌ No help / no refund<br/>"]

    %% Connections
    BG0 --> PLATFORM
    BG1 --> PLATFORM
    BG2 --> PLATFORM
    BG3 --> PLATFORM
    PLATFORM --> TG0
    PLATFORM --> TG1
    PLATFORM --> TG2
    TG0 --> DF0
    TG1 --> DF1
    TG2 --> DF2

    classDef businessGoal fill:#f3f4f6,color:#1f2937,stroke:#d1d5db,stroke-width:2px
    classDef platform fill:#e5e7eb,color:#111827,stroke:#9ca3af,stroke-width:3px
    classDef targetGroup fill:#f9fafb,color:#1f2937,stroke:#d1d5db,stroke-width:2px
    classDef drivingForces fill:#f3f4f6,color:#1f2937,stroke:#d1d5db,stroke-width:2px

    class BG0 businessGoal
    class BG1 businessGoal
    class BG2 businessGoal
    class BG3 businessGoal
    class PLATFORM platform
    class TG0 targetGroup
    class TG1 targetGroup
    class TG2 targetGroup
    class DF0 drivingForces
    class DF1 drivingForces
    class DF2 drivingForces
```

---

## Design Focus Statement

> **Design every surface to dissolve Devin the Diligent's fear of shipping a money bug — and to prove it fast.** The fresh-clone path must reach a real Stars payment in under 30 minutes (D−4 → D+1), and every transactional surface — Bea's checkout, Owen's dispatch and refunds — must *visibly demonstrate* the correctness guarantees (exactly-once, no oversell, reliable notification, audited) that Devin is evaluating (D−1, D−2). Extensibility and OSS-lifecycle cues must signal "this will not strand you" (D−3, D−5). When in doubt, optimize for *demonstrable correctness over feature breadth.*

**Primary Design Target:** Devin the Diligent (Developer Adopter)

**Must Address:**
- D−1 — fear of a money bug in production (the reason-to-adopt)
- D−4 — fear of wasted evaluation time (governs SM-1 / SM-2)
- D−2 / D+2 — no oversell / start production-shaped
- D+1 — trust earned fast (the "fresh clone → real payment" moment)

**Should Address:**
- D−3 / D−5 — not a throwaway demo / not fork-locked (extensibility + OSS lifecycle)
- Owen's O−1/O−2 and Bea's B−1/B−2 — the same correctness fears, from the operating and buying ends

---

## Cross-Group Patterns

### Shared Drivers
**Correctness is one fear seen from three angles.** Devin's D−1 (money bug) = Owen's O−1 (double-refund/oversell) = Bea's B−1 (pay and get nothing). The same skeleton guarantees — exactly-once fulfillment (FR-10), anti-oversell reservations (FR-9), transactional notification outbox (FR-19), audited mutations (FR-18) — resolve all three at once. **This is the product's central leverage: one set of correctness features satisfies every persona.**

### Unique Drivers
- **Devin only:** fast evaluation (D−4/D+1), extensibility (D+3), upgradeability (D+5), OSS-lifecycle trust — *developer* concerns no buyer or owner has.
- **Bea only:** zero-friction in-Telegram payment + live tracking — *consumer* concerns.
- **Owen only:** dispatch speed + honest net-of-fee economics — *operator* concerns.

### Potential Tensions
- **Speed vs. safety (SM-1 vs. SM-C1):** the drive to make setup fast must never weaken `initData` validation, secret hygiene, or idempotency. Design the *demo* to be fast; never the *defaults* to be loose.
- **Buyer friction vs. correctness:** Bea wants zero friction, but physical checkout legitimately needs an address and a reservation step. Resolve by making necessary steps feel instant and reactive — not by removing safety.

---

## Next Steps

- [ ] **Guide Phase 3 Scenarios** — outline UJ-1…UJ-4 as UX scenarios, each tracing to a prioritized driver
- [ ] **Use feature-impact-analysis.md** for build-order and design priority
- [ ] **Reference the Focus Statement** as the yardstick for every page spec
- [ ] **Validate assumptions** with real developer-adopters once a Hello-Store exists
- [ ] Living document — update as learnings emerge

---

_Generated with Whiteport Design Studio framework_
_Trigger Mapping methodology credits: Effect Mapping by Mijo Balic & Ingrid Domingues (inUse), adapted with negative driving forces_
