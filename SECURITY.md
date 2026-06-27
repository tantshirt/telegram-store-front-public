# Security Policy

Telegram Store Front handles real money (Telegram Stars and card payments) and
authentication, so we take security reports seriously.

## Supported versions

This is pre-1.0 software. Security fixes are applied to the latest `main` and the
most recent tagged release. Pin a specific version for production and watch releases.

| Version | Supported |
|---------|-----------|
| `main` (latest) | ✅ |
| latest tag | ✅ |
| older tags | ❌ — upgrade |

## Reporting a vulnerability

**Do not open a public issue for security problems.**

Report privately via GitHub's **"Report a vulnerability"** (Security → Advisories)
on this repository, or email the maintainers (see repo profile).

Please include:
- A description and impact assessment
- Steps to reproduce / a proof of concept
- Affected version/commit

**Response window:** we aim to acknowledge within **72 hours** and to ship or
disclose a fix (or a mitigation) within **30 days** for confirmed high-severity issues.

## Security-critical surfaces

When reviewing or contributing, these areas are load-bearing:
- **`initData` validation** (`convex/initData.ts`) — never trust `initDataUnsafe`.
- **Payment fulfillment** (`convex/payments.ts`, `convex/physical.ts`) — exactly-once,
  order-level paid guard, snapshot checks.
- **Webhook authenticity** (`convex/telegramWebhook.ts`, `convex/stripeWebhook.ts`) —
  secret-token / signature verification before any side effect.
- **Owner auth** (`convex/owner.ts`) — passcode + TOTP is a **skeleton**; production
  deployments MUST replace it with a hardened identity provider (see README →
  Production readiness).

## Dependency policy

Security-critical dependencies (Convex, Stripe, the Telegram SDK, crypto paths) are
version-ranged in `package.json` and pinned via `bun.lockb`. Bumps to these go through
review. Run `bun update` deliberately, not blindly.
