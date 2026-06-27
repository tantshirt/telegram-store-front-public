# Contributing to Telegram Store Front

Thanks for helping build a correct, open-source Telegram storefront. This skeleton is
meant to be **extended, not forked** — the most valuable contributions are Provider
Packs and hardening of the correctness-critical paths.

## Ground rules

- **Correctness first.** Anything touching payments, inventory, auth, or webhooks must
  preserve the guarantees: exactly-once fulfillment, no oversell, validated `initData`,
  verified webhooks, audited mutations. If you change these paths, the tests must still pass.
- **Test as you go.** Run `bun test` before opening a PR. New behavior on a money/inventory
  path needs a test (see `convex/*.test.ts` for the patterns — `convex-test` + Vitest).
- **Keep the core pack-agnostic.** Region/currency/courier/tax specifics belong in a
  Provider Pack, never hard-coded in checkout or fulfillment.

## Dev setup

See the README "Quick start". TL;DR: `bun install`, `bunx convex dev`, set the Convex env
secrets, `bun run seed:hello-store`, `bun dev`.

```bash
bun test          # run the test suite
bun run typecheck # tsc --noEmit
bun run lint
```

## Contributing a Provider Pack (the expected contribution)

A Provider Pack implements the interface in `convex/providerPacks.ts`
(`currency`, `deliveryFee`, `taxLine`, `courierPresets`, `validateAddress`). To add one:

1. Add your pack object to the registry in `convex/providerPacks.ts`.
2. Add a unit test asserting its delivery fee, tax line, and address validation.
3. Document any region-specific assumptions in the PR.

A pack must not require core-code changes to switch to — that's the whole point of the seam.

## Pull requests

- Branch from `main`; keep PRs focused.
- Describe what changed and why; link any issue.
- Ensure `bun test` + `bun run typecheck` are green.
- By contributing you agree your work is licensed under the project's **MIT** license
  (DCO-style: include `Signed-off-by:` in commits if you prefer an explicit sign-off).

## What not to do

- Don't weaken a default to make setup faster (no disabled `initData` validation, no
  committed secrets, no relaxed idempotency). See the README counter-metrics.
- Don't add a heavy dependency where a small, audited implementation will do.

## Reporting security issues

See [SECURITY.md](SECURITY.md) — please report privately, never in a public issue.
