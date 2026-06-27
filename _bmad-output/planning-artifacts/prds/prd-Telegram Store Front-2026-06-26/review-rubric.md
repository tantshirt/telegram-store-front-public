# PRD Quality Review — Telegram Store Front

## Overall verdict

This is a strong, unusually disciplined chain-top PRD: it has a real thesis ("a *correct* storefront skeleton where the developer experience is the product"), it names trade-offs instead of smoothing them, and the FR-by-FR "Consequences (testable)" pattern gives story creation crisp targets to lean on. What's at risk is small and fixable: one broken cross-reference (FR-1 points to FR-22 for owner auth, which actually lives in FR-18), and two done-ness soft spots on otherwise load-bearing correctness machinery (FR-19's unspecified retry ceiling `N` and "surfaced"; NFR-8 rate-limiting with no numeric bound). None of these undercut the PRD's usefulness as a feed into UX/architecture/stories; they are line-item corrections, not structural gaps.

## Decision-readiness — strong

Decisions are stated as decisions and the costs are shown, not implied. §4.3 doesn't just defer discount codes, it says why ("to keep v1 lean") and what the total *is* without them. §6.2 De-scopes TON, credit wallet, revocable entitlements, RMA, payout reconciliation — each with a one-line rationale rather than a silent drop. The Open Questions (§12) are genuinely open: Q1 (Stars/IAP policy state), Q2 (identity/session model), Q3 (order-number atomicity) are real forks with no pre-baked answer, and they correctly route to the addendum for options rather than pretending resolution.

The `[NOTE FOR PM]` callouts land at actual tensions, not safe checkpoints: §6.2 flags that revoke-on-refund is "emotionally load-bearing for sellers of valuable digital assets," and §4.12 flags that "region-agnostic" really means one shipped pack — both are places a reviewer *would* push back, and the PRD gets there first. Counter-metrics (SM-C1, SM-C2) explicitly name the failure modes of optimizing the headline metric (gutting `initData` validation / idempotency to shave setup time). This is the opposite of a smoothed-to-neutral document.

## Substance over theater — strong

No persona theater: one primary persona (Developer Adopter) with four concrete JTBD, and Buyer/Owner explicitly demoted to "Served-through actors … not who the PRD is *written for*" (§2.1). That restraint is exactly right for a skeleton whose customer is the adopter.

The Vision (§1) is product-specific, not swappable boilerplate — it names the four things "that actually bite in production" (payment idempotency under webhook retries, anti-oversell inventory, the Stars digital-only boundary, reliable post-purchase notifications), and those four recur as NFR-1 through NFR-4 and SM-3. The NFRs carry real thresholds and conditions rather than "must be scalable/secure": NFR-2 is "under concurrent checkout for the last unit, exactly one Order proceeds," NFR-9 is "median … ≤ 30 minutes." The "Why Now" (§7) cites concrete signals (mobile ~32% vs desktop ~3-4% Stars take rate; wallet live to tens of millions) — and honestly tags the soft one with `[ASSUMPTION: this is in flux — re-verify]`.

### Findings
- **low** "Why Now" stats are unsourced (§7) — The ~32%/~3-4% take-rate figures and "tens of millions" are load-bearing for the timing argument but have no citation. *Fix:* footnote the source, or mark them `[ASSUMPTION]` like the policy-state line right below them already is.

## Strategic coherence — strong

There is a single thesis and the features serve it. The bet is stated plainly in §1: the gap is "no production-grade, open-source skeleton … one that handles the parts that actually bite," and v1 is "deliberately a lean happy-path core." Prioritization follows the thesis rather than ease: the correctness cluster (FR-9 reservations, FR-10 exactly-once, FR-19 outbox) is treated as "the correctness heart of the Skeleton" (§4.4), while genuinely-easier surface area (discount codes, reviews, wishlists) is deferred. The MVP scope kind reads as problem-solving/platform-skeleton and the scope logic matches — "the smallest set of capabilities that proves the full purchase-to-delivery lifecycle works correctly."

Success Metrics validate the thesis instead of measuring activity: SM-1 measures time-to-running-store (the stated product promise), SM-3 measures zero-oversell/zero-double-charge (the correctness promise), and SM-4 (adoption) is honestly marked "tracked, no hard threshold for v1." Counter-metrics are present and pointed. No DAU/MAU vanity tell.

## Done-ness clarity — strong

This is the dimension the PRD invests in most, and it mostly pays off. Nearly every FR ends in "Consequences (testable)" with verifiable conditions: FR-1 specifies the exact HMAC keying and replay rejection; FR-9 gives "two concurrent checkouts for the last unit result in exactly one Order"; FR-10 gives "two deliveries of the same payment webhook produce one paid Order, one inventory commit, and one confirmation notification … in a single transactional mutation"; FR-11 gives "sequential per Shop with no gaps under concurrent checkouts." These are story-ready acceptance criteria, not adjectives. The few softer phrasings (FR-5 "rejected with a clear message," FR-6 "with guidance") are acceptable because the testable assertion sits beside them.

Two genuine gaps remain, both on correctness-critical machinery where stories will need exactness:

### Findings
- **medium** FR-19 retry ceiling is a placeholder and "surfaced" is undefined (§4.10) — "after N attempts a row is marked failed and surfaced" leaves both the ceiling `N` and the surfacing channel/audience unspecified. FR-19 underpins NFR-4 (notification reliability), a flagship guarantee; a story dev cannot test "surfaced" or pick `N`. *Fix:* set a default `N` (e.g., 5) and name where failed rows surface (audit log? owner dashboard? error sink per FR-20?).
- **medium** NFR-8 rate-limiting has no bound (§8) — "Expensive/abusable operations (auth, checkout, image upload) are rate-limited" gives no rate. The *mechanism* is correctly deferred to architecture, but the *threshold* is a product decision and is absent everywhere. As written it is the one NFR that reads as an adjective rather than a bound. *Fix:* state target limits (e.g., auth attempts/min/IP, checkout/min/Buyer), even if coarse, and leave mechanism to the addendum.
- **low** SM-2 "≥ 90%" lacks a denominator definition (§11) — "Percentage of clean-environment setup attempts" doesn't define what counts as an attempt or the measurement population (CI runs? real adopters?). Testable in spirit, ambiguous in practice. *Fix:* one clause naming the measurement harness (e.g., "scripted clean-VM CI runs across supported OSes").

## Scope honesty — strong

Omissions are explicit and they do real work. §5 Non-Goals is a six-item list of category-level exclusions ("Not a hosted SaaS," "Not a payments processor," "Not a tax-compliance engine"), and §6.2 then enumerates the feature-level deferrals with rationale. Inferences carry `[ASSUMPTION: …]` tags inline and round-trip into the §13 Assumptions Index. Deferred decisions get `[NOTE FOR PM]` at the two places a reviewer would actually worry (revoke-on-refund; net-of-fee Stars display). The addendum §C even preserves the deferred schemas "so they aren't lost," which is de-scoping done in the open rather than silently.

Open-items density is appropriate to stakes: 14 assumptions + 6 Open Questions + 3 PM-notes on a real-launch PRD that explicitly routes the unresolved mechanism choices to the architect (addendum §B) rather than leaving them dangling. For a chain-top PRD feeding architecture, that's calibrated, not bloated — none of the open items block the *capability* contract; they block *implementation*, which is the next stage's job.

## Downstream usability — strong

For a chain-top PRD this matters most, and it largely holds. The Glossary (§3) is thorough and the domain nouns (Buyer, Owner, Shop, Product, Variant, Cart, Order, Rail, Reservation, Shipment, Order Number, Idempotency Key, Notification Outbox, Provider Pack) are used verbatim and consistently across FRs, NFRs, and SM definitions. IDs are contiguous and unique: FR-1…FR-22, NFR-1…NFR-9, SM-1…SM-4 + SM-C1/C2, UJ-1…UJ-4. Each FR cluster reads standalone via Glossary terms rather than "see above." NFRs explicitly back-reference the FRs they validate, and SMs name the FRs/NFRs they validate — a clean traceability lattice for architecture and test design. The addendum sections map 1:1 to FRs (D → FR-7/8/10, E → FR-16), which is exactly what the downstream architect needs.

The one blemish is a misdirecting cross-reference (detailed in Mechanical notes): FR-1's "Out of Scope: owner authentication (see FR-22)" points to Provider Pack extensibility; owner auth is FR-18. A story dev chasing that pointer lands on the wrong requirement.

### Findings
- **medium** Broken cross-reference FR-1 → FR-22 for owner authentication (§4.1) — Should be FR-18. Misdirects anyone source-extracting the auth boundary. *Fix:* change "(see FR-22)" to "(see FR-18)".

## Shape fit — strong

The PRD is correctly shaped as a dual capability-spec-plus-journeys document and resists both over- and under-formalization. Because the primary persona is the Developer Adopter (a near-single-operator adoption story), the headline journey UJ-1 ("Sam stands up a live store before lunch") is a setup/DX journey — and the PRD elevates that to SM-1 and NFR-9, which is the right center of gravity for a skeleton. At the same time, because the skeleton must produce a usable Buyer/Owner product downstream, UJ-2/3/4 (Mara, Dev, Owen) carry the served-through experience with named protagonists and inline context — load-bearing for the UX stage that follows. That is the correct call for a chain-top PRD whose output feeds UX → architecture → stories; treating Buyer/Owner journeys as pure overhead would have under-formalized it. Tech-stack and mechanism detail is pushed to the addendum, keeping the PRD body at the capability/contract altitude it claims in §0. No shape mismatch.

## Mechanical notes

- **Broken cross-ref (the one real issue):** FR-1 (§4.1) "owner authentication (see FR-22)" should read **see FR-18** — FR-22 is Provider Pack extensibility. Flagged above as medium because it misdirects downstream extraction.
- **ID continuity:** FR-1…FR-22 contiguous, no gaps or duplicates; NFR-1…NFR-9 contiguous; SM-1…SM-4 plus SM-C1/SM-C2; UJ-1…UJ-4. Clean.
- **Assumptions Index roundtrip:** All 14 inline `[ASSUMPTION]` tags appear in the §13 index and every §13 entry appears inline. No orphans either direction.
- **Glossary drift:** Domain nouns are capitalized and used consistently; `Order Status` / `Shipment Status` state strings match between §3 and the addendum §E mapping table. No drift detected.
- **UJ protagonist naming:** Each UJ has a named protagonist (Sam, Mara, Dev, Owen) carrying persona + entry-state context inline. No floating UJs.
- **Minor:** FR-22 and §4.12 both deliver "Provider Pack extensibility" content; the `[NOTE FOR PM]` on the SEA-pack-only decision sits under §4.12 — fine, but ensure the §12 Open Questions don't need a matching entry for the "single pack at launch" confirmation (currently only a PM-note, not an Open Question).
- **Required sections:** Vision, Target User/JTBD, Glossary, Features/FRs, Non-Goals, MVP Scope, NFRs, Constraints, Success Metrics (with counter-metrics), Open Questions, Assumptions Index all present and appropriate to a real-launch chain-top PRD.
