# Telegram Store Front

> An open-source, self-hostable **Telegram Mini App storefront skeleton** — correctness-first. Clone it, configure it, and take a real Telegram Stars payment in minutes.

**Status:** Slice 0 (foundation) scaffolded. The commerce slices (auth → catalog → Stars checkout → fulfillment → refunds) are planned in [`design-artifacts/E-Development/00-development-roadmap.md`](design-artifacts/E-Development/00-development-roadmap.md).

**License:** MIT.

---

## What this is

A production-*shaped* foundation for selling inside Telegram: buyers pay without leaving the chat (**Stars** for digital, hosted **card checkout** for physical) and track fulfillment live; owners manage catalog, dispatch, and refunds. It bakes in the parts that bite in production — payment idempotency, anti-oversell inventory, validated Telegram auth, and reliable notifications.

It is *production-shaped, not production-complete* — see [Production readiness](#production-readiness) before taking real money.

---

## Tech

Next.js 15 (App Router) · React 19 · Tailwind v4 · **Convex** (reactive backend) · Telegram Mini App (`@telegram-apps/sdk`) · **Bun** (runtime + package manager) · Telegram Stars + Stripe hosted Checkout · Cloudflare R2 · PostHog + Sentry.

**Prerequisites:** [Bun](https://bun.sh) ≥ 1.1, a Telegram account, and `cloudflared` (or `ngrok`) for the dev tunnel. macOS / Linux / WSL2.

---

## Quick start (→ a real Stars payment)

First, create a bot with **@BotFather** (`/newbot`) and copy its token.

```bash
# 1. Install
bun install

# 2. Start the backend. This provisions your dev deployment and writes
#    NEXT_PUBLIC_CONVEX_URL + NEXT_PUBLIC_CONVEX_SITE_URL into .env.local for you.
bunx convex dev

# 3. Give CONVEX your bot secrets. These live in the Convex environment, NOT .env —
#    auth, payments, and the webhook all run inside Convex.
bunx convex env set TELEGRAM_BOT_TOKEN      <your-botfather-token>
bunx convex env set TELEGRAM_WEBHOOK_SECRET "$(openssl rand -hex 16)"
#    (copy the secret value it stores — you need the same one in step 4)
bunx convex env get TELEGRAM_WEBHOOK_SECRET

# 4. Point the bot's PAYMENT webhook at Convex's public .site URL (no tunnel needed).
#    Use your NEXT_PUBLIC_CONVEX_SITE_URL (from .env.local) and the SAME secret as above.
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  --data-urlencode "url=<CONVEX_SITE_URL>/telegram/webhook" \
  --data-urlencode "secret_token=<WEBHOOK_SECRET>" \
  --data-urlencode 'allowed_updates=["message","pre_checkout_query"]'
#    -> expect {"ok":true,"result":true,"description":"Webhook was set"}

# 5. Seed the demo shop (first order will be #1001)
bun run seed:hello-store

# 6. Run the Mini App frontend
bun dev

# 7. Expose the FRONTEND so Telegram can load the Mini App (new terminal).
#    Match the port bun dev printed (3000, or the next free port).
bun run tunnel          # cloudflared tunnel --url http://localhost:3000
#    -> in @BotFather: Bot Settings → Mini App (or /newapp) → set the Mini App URL
#       to the https tunnel URL.
```

Open your bot in Telegram, launch the Mini App, and buy the seeded digital product with Stars.

> **Two different URLs, on purpose:**
> - **Mini App URL** (set in BotFather) → your **tunnelled frontend** (Next, `localhost:3000`). This loads the storefront *inside* Telegram.
> - **Bot webhook** (set via `setWebhook`) → your **Convex `.site` URL**. This receives `pre_checkout_query` + `successful_payment`. It's public, so **no tunnel** is needed for payments.

> **Secrets live in two places:** the Next app only needs the two `NEXT_PUBLIC_CONVEX_*` URLs (auto-written to `.env.local`). The bot token + webhook secret (and any Stripe/R2/analytics keys) live in the **Convex environment** via `bunx convex env set`. Set required Convex secrets before paying, or the webhook/auth will reject with a clear message.

> 💸 Real Stars cost real money. The seed items are 30/50 ⭐ — for cheap testing, lower a product's `price` to `1` in `convex/seed.ts` (or edit it in the Convex dashboard).

### Troubleshooting
| Symptom | Likely cause | Fix |
|---|---|---|
| "Couldn't verify your Telegram session" | Bot token not set in Convex env, or device clock out of sync | `bunx convex env set TELEGRAM_BOT_TOKEN …`; sync your clock (`initData` `auth_date` is time-checked) |
| Paid, but order stays "Confirming…" | Webhook not reaching Convex, or secret mismatch | Re-run `setWebhook` to `<CONVEX_SITE_URL>/telegram/webhook`; ensure `secret_token` equals the Convex `TELEGRAM_WEBHOOK_SECRET` |
| Mini App won't open in Telegram | Tunnel URL rotated / not set as Mini App URL | Re-run `bun run tunnel`, update the BotFather Mini App URL |
| `convex env` errors | Wrong deployment selected | Ensure `bunx convex dev` is running / `CONVEX_DEPLOYMENT` is set in `.env.local` |

---

## Project layout

```
app/         Next.js App Router (Mini App storefront + owner dashboard)
components/  UI components (see design-artifacts/D-Design-System)
convex/      Backend: schema + queries/mutations/actions/httpActions/crons
lib/         tma client, env validation
design-artifacts/   The full WDS design package (brief → trigger map → specs → design system → build plan)
_bmad-output/       PRD + engineering SPEC set (source of truth for correctness contracts)
```

---

## What's built (v1)

- **Buyer — digital:** browse → pay with **Stars** → instant access (revocable on refund)
- **Buyer — physical:** cart → **anti-oversell reservation** → **Stripe** card checkout → live order tracking
- **Owner dashboard:** passcode + TOTP auth, catalog CRUD, fulfillment/dispatch, refunds, audit log + outbox retry
- **Correctness:** exactly-once fulfillment, no oversell, validated `initData`, verified webhooks, transactional notification outbox — all covered by `bun test` (see `convex/*.test.ts`)
- **Extensible:** Provider Packs + OSS lifecycle (below)

The design package (brief → trigger map → specs → design system → build plan) lives in
`design-artifacts/`; the correctness contracts (FR-1…22, NFR-1…11) live in `_bmad-output/`.

## Provider Packs

A **Provider Pack** localizes the skeleton without touching core code — currency, delivery
fee, tax line, courier presets, and address validation, behind the interface in
`convex/providerPacks.ts`. Two ship to prove the seam:

- `generic` — USD, flat delivery fee, no tax, DHL/UPS/FedEx presets
- `sea` — THB, VAT 7% line, Kerry/J&T/Flash presets

Set a shop's pack via its `providerPack` field. To add your own, see
[CONTRIBUTING.md](CONTRIBUTING.md) — it's the expected community contribution.

## Versioning & upgrades

- **SemVer**, pre-1.0. Breaking changes to the config contract, Provider Pack interface,
  or data model are called out in release notes with a migration note.
- Customized a fork? Pull upstream releases via the documented upgrade path; schema
  changes ship with migrations safe to run against live Order/Payment data.
- Security: [SECURITY.md](SECURITY.md) · Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · License: **MIT**.

---

## Production readiness

Before taking real money you MUST address (deliberately left to you):
- **Owner authentication** — replace the skeleton passcode + TOTP with a hardened IdP.
- **Live keys** — your own Stripe / R2 / analytics production credentials.
- **Webhooks** — register production URLs + verify secrets.
- **Legal/compliance** — consumer-refund, VAT/tax, and data-protection obligations are yours.
- **Hardening** — production secret storage, rate-limit thresholds, backups.

---

_Built with the Whiteport Design Studio (WDS) methodology._
