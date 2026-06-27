# DX / Dev-Product Review — Telegram Store Front PRD

**Reviewer lens:** Is this PRD coherent and complete *as a developer product*? An OSS skeleton's headline metric is "time-to-running-store" (clone → live Stars payment in ≤30 min). OSS skeletons live or die on developer experience, extensibility, and trust.

**Date:** 2026-06-26
**Artifacts reviewed:** `prd.md`, `addendum.md`

---

## Verdict

**Conditionally sound, but not yet shippable as a developer-product spec.** The PRD is unusually self-aware about DX — it elevates the 30-minute budget to an NFR (NFR-9), defines counter-metrics against gaming it (SM-C1/C2), and treats the config surface as a contract (§9). That framing is genuinely strong and rare. But the *measurement* of the headline metric is aspirational, not testable; the extensibility "contract" is asserted without an interface definition; and the OSS-trust surface (security disclosure, contribution model, version pinning, upgrade path, the "skeleton auth is not production" caveat) is under-specified for a project where adopters will take real money. The PRD also drifts, in places, into talking like a single live store rather than a skeleton others clone.

Net: the bones are right, but several DX/OSS-critical contracts are named-but-not-specified, and one headline claim ("region-agnostic core") is in tension with what actually ships.

---

## 1. DX as a Requirement (FR-21, FR-22, NFR-9, SM-1/SM-2)

### F-1 — "Time-to-running-store" is asserted, not made measurable [HIGH]
**Location:** SM-1, NFR-9, FR-21
**Gap:** The ≤30-min / ≥90% targets have no defined measurement protocol. Critical unknowns: *Whose* clock — a developer who already has a Telegram bot, Convex account, Stripe account, and a tunnel tool installed, or a true cold-start including account creation? SM-1 says "following only the README" but the path in UJ-1 requires creating a BotFather bot, a Convex deployment, and (per addendum) Cloudflare R2, PostHog, Sentry, and Stripe accounts. Standing up R2 + Stripe + Convex accounts alone can blow the 30-min budget before any code runs. The metric is currently un-fal­sifiable: there is no defined starting state, no defined "developer profile," no instrumentation for how the time is captured, and no sample size for "median."
**Suggested fix:** Define a measurement harness: (a) a precise pre-req baseline ("assumes Node X, Telegram account, and accounts already created for Convex/Stripe/R2" OR explicitly counts account creation), (b) a checkpointed setup checklist with timestamps, (c) sample size and environment for "median" and "≥90%", (d) state whether the Stars payment uses a test mode or real XTR. Without this, SM-1 cannot pass or fail a review.

### F-2 — Required-secret surface is far larger than the README narrative admits [HIGH]
**Location:** FR-21, NFR-7, Addendum §A env-vars
**Gap:** FR-21's consequences mention only BotFather token, run backend+frontend, tunnel, seed. But the addendum lists ~18 env vars spanning Convex, Telegram (token + webhook secret + username), R2 (4 vars), Stripe (2 vars), PostHog (2), Sentry, and owner auth (pass hash + TOTP secret). To reach a *digital* Stars payment, several of these (R2, Stripe) are arguably irrelevant — but the PRD never defines a **minimal secret set for the hello-store happy path** vs. the full set. A developer chasing 30 minutes should not be forced to create a Cloudflare R2 bucket and a Stripe account just to buy a Stars digital product. This is the single biggest hidden DX tax.
**Suggested fix:** Split the config contract into **"required to reach first Stars payment"** vs. **"required for full feature set (card/physical, images, analytics)."** Make optional integrations no-op/stubbed by default (e.g., image upload disabled, Sentry/PostHog off, Stripe lazy) so the hello-store path needs the smallest possible secret set. Add this tiering to §9 and FR-21.

### F-3 — The dev-tunnel is the classic DX cliff and is under-specified [HIGH]
**Location:** FR-21, UJ-1
**Gap:** Telegram webhooks require a public HTTPS URL, so a tunnel (ngrok/cloudflared) is mandatory for local dev. This is historically *the* highest-friction, highest-failure step (tunnel URL rotation on free ngrok, webhook re-registration, HTTPS cert quirks, BotFather domain allow-listing for Mini Apps). FR-21 mentions "the dev tunnel" once and lists "missing tunnel" in troubleshooting, but specifies nothing about: which tunnel tool is recommended/pinned, how the webhook URL gets registered (manual vs. scripted), what happens when the tunnel URL changes between sessions, and whether the Mini App domain must be set in BotFather. This is where SM-2's ≥90% will actually fail.
**Suggested fix:** Add explicit FR consequences: a documented/scripted tunnel-and-webhook-registration step (ideally `npm run dev:tunnel` that registers the webhook automatically), guidance on URL rotation, and the BotFather Mini App domain step. Consider whether a deploy-to-Convex-cloud path avoids the tunnel entirely for first-run, which could be the single biggest 30-min unlock.

### F-4 — Supported OS / runtime versions are unspecified [MEDIUM]
**Location:** FR-21, NFR-9, addendum §A
**Gap:** No statement of supported Node version(s), package manager (npm/pnpm/yarn), OS (macOS/Linux/WSL/Windows), or shell assumptions. "Reproducible on a clean environment" (FR-21, SM-2) is undefined without a declared environment matrix. OSS setup failures cluster around Node-version and Windows-path issues.
**Suggested fix:** Declare a supported matrix (e.g., Node ≥ X LTS, pnpm, macOS/Linux + WSL2; Windows-native caveats). Add an engines field requirement and a preflight/doctor script to NFR/FR.

### F-5 — Error-message quality is a requirement but only half-specified [MEDIUM]
**Location:** NFR-7, FR-21, FR-1
**Gap:** The PRD does well to require fail-fast on missing secrets (NFR-7) and to name `initData` failure causes in troubleshooting (FR-1, UJ-1 edge case). But "clear message" is asserted, not specified. There's no requirement that errors be *actionable* (name the missing var, link the doc section, suggest the fix) and no coverage of the *other* common first-run failures: wrong webhook secret, tunnel not reachable, Convex not deployed, clock skew, BotFather domain not set. Error-message quality is arguably the highest-leverage DX lever and deserves first-class treatment.
**Suggested fix:** Add an FR or NFR: "Setup-time failures produce actionable errors that name the offending config and point to the troubleshooting section." Enumerate the canonical first-run failure set and require each to have a named, tested error path. A `doctor`/preflight command that checks all prerequisites is the standard solution.

### F-6 — Seed data + teardown/idempotency of setup not specified [MEDIUM]
**Location:** FR-21 (Hello-Store), Glossary "Hello-Store"
**Gap:** The Hello-Store seed is central but its mechanics are unspecified: Is seeding idempotent (safe to re-run)? How does a developer **reset** to a clean state (re-seed, wipe orders) after a test purchase? Is there a teardown to remove the demo data when switching to the client's real catalog (UJ-1 resolution explicitly has Sam "swapping in the client's catalog")? After buying the seeded product once, can they buy again, or is it now out of stock (FR-9 reservations/inventory)? A one-shot seed with no reset is a known DX trap for "let me try that again."
**Suggested fix:** Specify seed idempotency, a `seed`/`reset`/`teardown` command set, and how the demo data is cleanly removed/replaced. Tie to SM-2 (re-attempts should be cheap).

### F-7 — No "is it working?" success signal / smoke check [LOW-MEDIUM]
**Location:** FR-21, SM-1/SM-2
**Gap:** The dev knows they succeeded only by manually buying a Stars product. There's no specified health/smoke endpoint or self-test that confirms "all secrets valid, webhook reachable, bot reachable, DB seeded" before the human attempts a payment. This raises measurement noise for SM-1 and frustration for SM-2.
**Suggested fix:** Add a smoke/healthcheck command (the `doctor` from F-5) that validates the full chain end-to-end and prints a green/red checklist.

### Positive (DX)
- Elevating the 30-min budget to NFR-9 and pairing SM-1 with counter-metric SM-C1 ("don't buy setup speed by weakening `initData`/secrets/idempotency") is excellent product discipline and should be preserved verbatim.
- FR-21's fail-fast-on-missing-secret and named-troubleshooting-causes are the right instincts; they just need to be widened (F-2, F-3, F-5).

---

## 2. Adopter Surface as a Contract (§9, FR-22)

### F-8 — The Provider Pack "contract" has no interface definition [HIGH]
**Location:** §9 (Provider Pack contract), FR-22
**Gap:** §9 calls the Provider Pack a contract and FR-22 claims adopters "swap currency/courier/tax without forking core," but **no interface is defined** — not even at the capability level. What is the shape of a pack? What exactly is pluggable: currency code + formatting, courier preset list (name + URL template), one tax rule (rate + label + applicability)? Is a tax "rule" a flat rate or a function? Can a pack add a courier whose tracking URL needs non-template logic? Can currency affect Stars (XTR is fixed) or only Card display? Without a defined surface, "swap without forking" is an aspiration, not a contract. An adopter's first question — "what do I implement to add a Brazil pack?" — has no answer in the PRD.
**Suggested fix:** Define the Provider Pack interface at the contract level (even if mechanism is deferred to architecture): the exact fields/capabilities a pack provides, what is data vs. code, and the guaranteed-stable shape. State explicitly which of currency/courier/tax are pure-data vs. require logic. This is the load-bearing extensibility claim and currently the weakest-specified part of §9.

### F-9 — "Region-agnostic core, SEA as the only shipped pack" is a real coherence tension [MEDIUM-HIGH]
**Location:** FR-22 Notes ("NOTE FOR PM"), §6.2, §9
**Gap:** The PRD itself flags this (the FR-22 note asks the PM to confirm), so it's a known open issue — but it's left unresolved and is genuinely risky for an OSS launch. Shipping exactly one pack means the pack interface is, in practice, **untested against a second implementation** — the single most common way "pluggable" abstractions turn out to be accidentally SEA-coupled. You cannot credibly claim "region-agnostic" with N=1. The claim isn't a contradiction *if* the interface is proven by a second reference, but with one pack it's unverified.
**Suggested fix:** Either (a) ship a **second minimal pack** (even a trivial "US-no-tax" or "generic/default" pack) purely to prove the seam — this is cheap insurance and converts the claim from asserted to demonstrated; or (b) soften the language from "region-agnostic" to "region-pluggable, SEA reference pack shipped; the seam is documented but only validated against one pack in v1," and add a test/acceptance criterion that the core contains no hardcoded SEA values outside the pack. Option (a) is strongly preferred for an extensibility-selling skeleton. Add an acceptance check: grep-able assurance that currency/courier/tax constants live only in packs.

### F-10 — Product-type extension claim is asserted but not bounded [MEDIUM]
**Location:** §9 (Product-type extension), Glossary "Product"
**Gap:** §9 says the digital/physical type "anticipates additional types (e.g., a future credit pack) without rewriting checkout," but FR-6 *hard-enforces* single-rail carts keyed to exactly digital→Stars / physical→Card, and the rail enum is closed. Adding a third type implies a new rail and new cart-mixing rules — that *is* checkout surgery. The extension point is claimed at a level the design doesn't obviously support. Either the type→rail mapping is a documented extension seam, or the claim overpromises.
**Suggested fix:** Clarify what "add a product type without rewriting checkout" concretely permits in v1: is the type→rail routing table an extension point, or is this purely a v2 aspiration? If aspirational, mark it as such in §9 rather than presenting it as a current contract.

### F-11 — Config contract lacks change-management specifics [MEDIUM]
**Location:** §9 (Configuration contract)
**Gap:** §9 says "breaking changes to required config are called out in release notes" — good — but doesn't define: a deprecation window for renamed/removed vars, whether removed vars fail-fast vs. warn, or how an adopter's customized `.env` survives an upgrade. For a self-hosted skeleton, env drift across versions is a top upgrade-pain source.
**Suggested fix:** Add a config-versioning policy: deprecation window, warn-then-fail on renamed vars, and a documented diff of `.env.example` per release.

---

## 3. Open-Source-Specific Gaps

### F-12 — No security-disclosure / vulnerability-reporting policy [CRITICAL]
**Location:** Absent (license is MIT, §9)
**Gap:** This is a payments-handling skeleton that validates auth, processes webhooks, holds owner credentials (TOTP secret, pass hash), and signs Stars payloads. It has **no SECURITY.md / responsible-disclosure policy, no security contact, no statement of which versions receive security fixes.** For software people will use to take real money, the absence of a disclosure channel is a critical trust gap — a researcher who finds an `initData`-bypass or idempotency hole has nowhere to report it, and adopters have no way to learn about/patch it.
**Suggested fix:** Require a SECURITY.md with a disclosure contact and SLA, a security-advisory channel (GitHub Security Advisories), and a stated supported-versions-for-security-fixes policy. Given the threat surface (NFR-1/2/3, payment idempotency, auth), this should be a launch blocker, not a nicety.

### F-13 — "Skeleton auth is not production" caveat is buried, not prominent [CRITICAL]
**Location:** FR-18 assumption, §10 Security, addendum §A — *not* in Vision/§0/README requirements
**Gap:** The PRD repeatedly admits the owner auth (passcode + TOTP, hashed pass) is a skeleton and "a production IdP is recommended (out of scope)." But this caveat lives in an FR assumption and a constraints sub-bullet. The headline narrative (Vision, UJ-1) actively encourages a developer to "stand up a live store before lunch" and "ship a product, not a demo" and hand it to a client/merchant taking **real money**. The gap between "ship a product to your client" and "by the way the owner auth isn't production-grade" is exactly the kind of thing that, undisclosed-prominently, gets someone's store compromised. Trust requires this caveat be load-bearing and unmissable, not a footnote.
**Suggested fix:** Add a prominent **"Production Readiness / Not-Yet-Production" section** (and matching README banner requirement) that enumerates every skeleton-grade shortcut a developer MUST harden before taking real money: owner auth, rate-limit mechanism (NFR-8, still an open question), absence of revoke-on-refund for digital goods (FR-13), no payout/fee reconciliation, no formal pen-test. Reconcile the Vision's "ship a product, not a demo" language with this list — currently they contradict.

### F-14 — No contribution model [HIGH]
**Location:** Absent
**Gap:** An OSS skeleton that wants stars/forks/adoption (SM-4) has no stated contribution path: no CONTRIBUTING.md requirement, no PR/issue norms, no governance/maintainer model, no statement of whether the project accepts community provider packs (which is the *natural* contribution — F-9's missing second pack would ideally come from the community). For a project whose extensibility story is "add a pack," the contribution model for packs is strategically central and entirely absent.
**Suggested fix:** Require CONTRIBUTING.md, a defined provider-pack contribution path (with the F-8 interface as the contract contributors target), issue/PR templates, and a light governance note. Consider a `packs/` contrib directory convention.

### F-15 — Dependency / version-pinning policy is deferred to the addendum and thin [HIGH]
**Location:** §9 assumption ("Dependency-pinning policy lives in the addendum"), addendum §A
**Gap:** The pin policy is promised in the addendum but the addendum's §A is only a tech-stack table with **no actual pinning policy, no lockfile commitment, no supply-chain stance.** This is a payments app depending on Convex, Stripe SDK, Telegram SDKs, `@tma-js/init-data-node` (security-critical — it validates auth). Unpinned or loosely-pinned security-critical deps are a direct route to a broken or compromised first-run. Also no Dependabot/renovate stance, no SBOM, no statement on how adopters get notified of a vulnerable transitive dep.
**Suggested fix:** Actually write the policy: commit lockfiles, pin security-critical deps (`init-data-node`, payment SDKs) to exact/known-good ranges, state an update cadence, and recommend automated dependency-update tooling. Call out that `initData` validation and webhook-signature libs are security-critical and version-sensitive.

### F-16 — No upgrade path for adopters who customized [HIGH]
**Location:** §9 (Versioning), absent elsewhere
**Gap:** This is a **skeleton you fork and modify** — UJ-1 ends with Sam "swapping in the client's catalog and branding." Yet there's no upgrade story: how does an adopter who edited core pull in a v1.1 payment-correctness fix without a painful merge? This is the central, unavoidable tension of the "clone-and-customize skeleton" model and the PRD doesn't address it at all. For payment/security fixes specifically, a broken upgrade path means adopters stay on vulnerable versions.
**Suggested fix:** State an upgrade philosophy: keep the customization surface (packs, env, branding, catalog = data) separate from the upgradable core, document which files are "yours to edit" vs. "ours to update," and provide upgrade notes / a migration guide convention per release. This also strengthens the F-8 pack interface rationale (packs as the customization seam that survives upgrades).

### F-17 — No demo / screenshots / live reference requirement [MEDIUM]
**Location:** Absent (FR-21 covers local run, not evaluation-before-clone)
**Gap:** UJ-1's persona "wants proof it works before committing" — but the only proof path is cloning and doing the full setup. OSS adoption funnels heavily on a README with screenshots/GIF and ideally a hosted demo or video, so a developer can evaluate in 60 seconds before spending 30 minutes. There's no requirement for visual proof, a demo bot, or a walkthrough video/GIF. This directly suppresses SM-4.
**Suggested fix:** Add a requirement for README screenshots/GIF of the buyer + owner flows, and consider a public demo bot or a recorded end-to-end video. Cheap, high-leverage for adoption.

### F-18 — No license-compatibility / third-party-notice handling [LOW]
**Location:** §9 (MIT)
**Gap:** MIT is stated for the skeleton, but no NOTICE/third-party-license accounting for bundled deps, and no statement on the SEA pack's courier presets/trademarks (carrier names/URL templates may carry brand/usage considerations).
**Suggested fix:** Add a third-party-notices requirement and a note that courier presets reference carrier brands nominatively.

---

## 4. Versioning & Breaking-Change Policy (§9)

### F-19 — Versioning policy is one assumption-tagged sentence; inadequate for businesses built on it [HIGH]
**Location:** §9 ("Versioning & license"), §13
**Gap:** The entire policy is: "`[ASSUMPTION: semantic-versioned releases; pre-1.0 may carry breaking changes flagged in release notes.]`" It is itself tagged as an unconfirmed assumption. For a skeleton people build *businesses* on, this is thin: no definition of what "breaking" means for *this* product's contracts (the §9 surfaces: env vars, Provider Pack interface, product-type/rail enum, DB schema/migrations, webhook payload shapes), no migration-guide commitment, no LTS/support-window stance, no changelog requirement, and no policy for **data-migration** breaking changes (schema changes are the scariest for a self-hosted store with live orders). "pre-1.0 may carry breaking changes" with no further guarantee is fine for a toy but not for real-money adopters.
**Suggested fix:** Promote versioning from an assumption to a defined policy: (a) enumerate the versioned contract surfaces, (b) require a CHANGELOG and migration notes for any breaking change, (c) define a data/schema-migration policy (migrations shipped, tested, reversible where possible), (d) state a support/LTS stance even if minimal, (e) commit to flagging payment-correctness/security fixes distinctly so adopters prioritize them. Resolve the assumption rather than shipping it open.

### F-20 — No schema/data migration story anywhere [HIGH]
**Location:** Absent (relevant to §9, addendum §C)
**Gap:** The addendum §C explicitly anticipates v2 schema additions (`entitlements`, `payouts`, `ledgerEntries`, etc.). A self-hosted store upgrading from v1→v1.1→v2 has **live order/payment data**. There's no migration-framework requirement, no statement that upgrades preserve data, no rollback stance. This is the highest-stakes upgrade risk (losing/corrupting order or payment records) and it's unaddressed.
**Suggested fix:** Require a migration approach (Convex schema migration pattern), a guarantee that documented upgrades preserve existing orders/payments, and migration testing as an acceptance criterion. Tie to F-16.

---

## 5. Coherence — Does the Dev-Product Framing Hold?

### F-21 — Periodic drift into "single live store" framing [MEDIUM]
**Location:** Vision (§1), §2.3 UJs, §11
**Gap:** The PRD is mostly disciplined (Glossary defines Skeleton/Developer Adopter as the product/customer; §0 states the build team + adopter are the readers). But it drifts:
- Vision §1 mid-paragraph shifts from "skeleton a developer can clone" into describing *the store itself* ("buyers discover products, pay without leaving Telegram... owners manage catalog") as if the product were a running store, not a codebase. This is defensible as describing capabilities, but the prose blurs the line.
- UJ-2/UJ-3/UJ-4 (Mara/Dev/Owen) are *end-user* journeys, not *adopter* journeys. The PRD acknowledges buyers/owners are "served-through actors, not who the PRD is written for" (§2.1) — yet three of the four headline User Journeys are written for exactly those non-primary actors. Only UJ-1 (Sam) is an adopter journey. For a dev-product, the adopter journeys (evaluate → clone → configure → extend → upgrade → hand off) are under-represented; there is no journey for "adopter swaps in a provider pack," "adopter upgrades to a new version," or "adopter hardens auth for production."
- SM-4 mixes "deployed instances" (adopter metric) cleanly, but SM-1/SM-3 read as product-quality metrics — coherent — while the body occasionally evaluates the running store's correctness as if it were the deliverable rather than the skeleton's guarantees. (This one is mostly fine.)
**Suggested fix:** (a) Tighten the Vision paragraph to keep the skeleton as grammatical subject. (b) Add adopter-centric journeys: pack-swap, version-upgrade-with-customizations, production-hardening handoff. Keep UJ-2/3/4 but frame them explicitly as "capabilities the skeleton must deliver," subordinate to the adopter journeys. This realigns the User Journeys with the stated primary persona.

### F-22 — "Production-shaped" vs. "not production" internal contradiction [MEDIUM]
**Location:** §1 Vision ("start from production-shaped instead of rediscovering landmines"; "ship a product, not a demo") vs. FR-18/§10 ("production IdP out of scope")
**Gap:** Already noted in F-13 from the trust angle; flagging here as a *coherence* defect. The Vision sells "production-shaped" and "ship a product, not a demo," while the body repeatedly scopes out the things that make auth production-grade. Both can be true (correctness primitives are production-shaped; auth is not) but the PRD never reconciles them, leaving a reader with two contradictory impressions.
**Suggested fix:** Add one explicit reconciling sentence in the Vision: "production-shaped *correctness primitives* (idempotency, anti-oversell, auth validation, audit) — but the owner-auth and a few operational surfaces are deliberately skeleton-grade and MUST be hardened before production; see Production Readiness." This makes the dual nature intentional and honest rather than contradictory.

---

## Findings Summary (by severity)

| # | Severity | Area | Finding |
|---|---|---|---|
| F-12 | CRITICAL | OSS trust | No security-disclosure policy for a real-money payments skeleton |
| F-13 | CRITICAL | OSS trust | "Skeleton auth not production" caveat buried, not prominent |
| F-1 | HIGH | DX measurability | 30-min/90% metrics have no measurement protocol or defined start-state |
| F-2 | HIGH | DX | No minimal-secret-set for hello-store vs. full feature set |
| F-3 | HIGH | DX | Dev-tunnel (the classic friction cliff) under-specified |
| F-8 | HIGH | Extensibility | Provider Pack "contract" has no interface definition |
| F-14 | HIGH | OSS | No contribution model (esp. for community packs) |
| F-15 | HIGH | OSS | Dependency/version-pinning policy promised but not written; security-critical deps |
| F-16 | HIGH | OSS | No upgrade path for adopters who customized |
| F-19 | HIGH | Versioning | Versioning policy is one unconfirmed assumption; inadequate for businesses |
| F-20 | HIGH | Versioning | No schema/data-migration story for live order/payment data |
| F-9 | MED-HIGH | Coherence | "Region-agnostic" claimed with N=1 pack; seam unvalidated |
| F-4 | MEDIUM | DX | Supported OS/runtime versions unspecified |
| F-5 | MEDIUM | DX | Error-message quality asserted, not specified; no doctor/preflight |
| F-6 | MEDIUM | DX | Seed idempotency / reset / teardown unspecified |
| F-10 | MEDIUM | Extensibility | Product-type extension claim exceeds what closed rail-enum supports |
| F-11 | MEDIUM | Extensibility | Config contract lacks deprecation/upgrade specifics |
| F-17 | MEDIUM | OSS | No demo/screenshots/eval-before-clone requirement (suppresses SM-4) |
| F-21 | MEDIUM | Coherence | 3 of 4 headline journeys are end-user, not adopter; drift in Vision prose |
| F-22 | MEDIUM | Coherence | "Production-shaped/ship a product" vs. "auth not production" unreconciled |
| F-7 | LOW-MED | DX | No smoke/healthcheck success signal |
| F-18 | LOW | OSS | No third-party-notice / courier-trademark handling |

**Counts:** 2 critical, 9 high, 1 med-high, 7 medium, 1 low-med, 1 low.

---

## Top Recommendations (priority order)

1. **Add a SECURITY.md / disclosure policy and a prominent Production-Readiness section** (F-12, F-13, F-22) — these are launch blockers for a real-money OSS skeleton.
2. **Make the 30-min metric testable** (F-1, F-2, F-3, F-5, F-7): define start-state, tier the secret set to a minimal hello-store path, script the tunnel+webhook step, and add a `doctor`/preflight smoke check. This is the headline metric — it must be falsifiable.
3. **Define the Provider Pack interface and ship a second proof pack** (F-8, F-9) — convert the central extensibility claim from asserted to demonstrated.
4. **Write the real OSS lifecycle policies** (F-14, F-15, F-16, F-19, F-20): contribution model, dependency pinning, upgrade path for customizers, versioning, and data migration. People will build businesses on this.
5. **Add adopter-centric user journeys** (F-21) — pack-swap, upgrade-with-customizations, production-hardening — so the User Journeys match the stated primary persona.
