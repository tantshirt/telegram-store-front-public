# Reconciliation — Spec set vs PRD

Source: `_bmad-output/specs/spec-telegram-storefront/` (6 files) · against `prd.md` + `addendum.md`

**Verdict:** PRD captures v1 correctly. 3 minor gaps, 1 unacknowledged contradiction, 1 trust-feature omission. No blocking issues; no factual drift. All 13 SPEC constraints captured or apply only to deferred features.

## Gaps
- **A. Multi-shipment UX (minor-medium)** — data-model allows many shipments/order; FR-15 assumes single fulfillment action. Owner-dashboard UX for split shipments undefined. Clarify "one shipment/order in v1" OR design the seam.
- **B. Proof-of-delivery upload (minor)** — `proofOfDeliveryUrl` in schema; FR-14 shows photo "if present" but FR-15 doesn't state the owner upload UI on the delivered status bump.
- **C. Carrier logo display (trivial)** — `logoUrl?` exists; FR-14/15 don't confirm logo shown.

## Contradiction (unacknowledged)
- **carrier_webhook** — `shipmentEvents.source` enum includes `carrier_webhook`, but SPEC non-goal forbids carrier-webhook ingestion. PRD resolves by silence. Add note: enum value reserved for v2; v1 sources = owner/system only.

## Trust-feature omission
- **Stars net-of-fee visibility** — payment-rails.md: owner-facing Stars figures shown net (~21-day Fragment hold, ~⅓ mobile IAP fee), never gross. Only in addendum F. If v1 shows any Stars amount to owner (incl. refunds), PRD should commit to net.

## Verified correct (no drift)
Idempotency key format, HMAC scheme, ~10s pre-checkout window, order-number format, 15-min reservation, status mapping, /paysupport mandatory. Deferrals (tax, rate-limit, order-number atomicity, identity, TON) all explicitly captured.
