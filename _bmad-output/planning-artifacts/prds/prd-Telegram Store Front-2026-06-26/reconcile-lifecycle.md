# Reconciliation — Lifecycle doc vs PRD

Source: `Telegram Mini App Storefront Lifecycle.md` · against `prd.md` + `addendum.md`

**Verdict:** No mis-scopings, no factual errors. Scope reduction (lean v1) is deliberate and justified. Gaps are implementation-guidance and trust-feature clarifications.

## Gaps (source content not in PRD, not explicitly deferred)
1. **SEA logistics specificity** — source enumerates carriers (GrabExpress, Lalamove, Flash/J&T, Kerry, Ninja Van, Thailand Post, GHN/GHTK) with distinct tracking models + proof-of-delivery; PRD's "SEA pack" (FR-22) never enumerates them.
2. **Notification outbox retry/backoff** — source gives full cron pattern (claim pending, increment attempts w/ backoff, give up+alert after N). FR-19 says only "backoff and retries"; threshold/formula/surfacing unspecified.
3. **Convex httpAction DB constraint** — source flags httpActions can't touch `ctx.db`; only in addendum F, not surfaced where implementers act.
4. **Image processing** — source warns `sharp` needs Node runtime; edge-transform preferred. Omitted from PRD + addendum body.
5. **Auth identity model** — source has detailed stateless-vs-session pros/cons; PRD leaves as open Q2.

## Secondary
6. Shipping zone + free-threshold (PRD simplifies to flat per-zone). 7. Proof-of-delivery upload flow not explicit in FR-15. 8. Multi-shipment aggregation not a tested FR scenario. 9. Audit-log scope not enumerated (FR-18). 10. Stars ~21-day hold / ~⅓ mobile IAP fee not in PRD body. 11. Notification types not enumerated. 12. Min-viable support path no guidance. 13. Order-number gaplessness left as open mechanism. 14. Pre-checkout-vs-fulfillment correctness underemphasized.

## Correctly deferred (no gap)
TON, discount codes, revocable entitlements, multi-admin RBAC, full e-tax invoicing.
