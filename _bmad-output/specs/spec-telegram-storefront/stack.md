# Stack & Conventions

Implementation prescriptions the source commits to. These are HOW, kept out of the SPEC kernel but binding on downstream architecture/dev. Worked code for each lives in the source doc (frontmatter `sources:`).

## Technology choices

| Concern | Choice |
|---|---|
| Frontend | Next.js 15 (App Router) + React + Tailwind, deployed on Vercel |
| Mini App bridge | Telegram WebApp API via `@telegram-apps/sdk` / `@tma.js/sdk`; include `telegram-web-app.js` |
| Backend | Convex (DB + queries/mutations/actions/httpActions/scheduled functions) |
| Telegram integration | `convex-telegram` component (typed Bot API client + webhook routing + secret verification) |
| `initData` validation | official HMAC scheme; `@tma-js/init-data-node` validator (with max-age) |
| Digital payments | Telegram Stars (XTR) via Bot Payments (`createInvoiceLink` / `sendInvoice` + `openInvoice`) |
| Card payments | Stripe hosted Checkout |
| Crypto payments | TON via Toncenter / TonAPI (memo or per-order address) |
| Media | Cloudflare R2 (presigned S3 URLs or `@convex-dev/r2`) for public product images; Convex File Storage for small/private assets (receipts, exports) |
| Image transforms | Cloudflare Images / R2 edge resizing (preferred); client-side downscale before upload; `sharp` only inside a `"use node"` action if unavoidable |
| Analytics | PostHog (`posthog-js`, proxied via Next rewrites to dodge ad-blockers) |
| Errors | Sentry (`@sentry/nextjs`, client + server configs, CI source-map upload) |
| Owner auth (skeleton) | passcode + TOTP → HTTP-only session/JWT |

## Where logic lives in Convex

- **Queries** — read-only, reactive; consumed via `useQuery` (catalog, cart snapshot, order history, tracking, dashboards).
- **Mutations** — the *only* place tables change; transactional (cart, order creation, inventory, discounts, reviews, ledger). Exactly-once execution underpins the idempotency and outbox patterns.
- **Actions** — non-transactional, side-effecting (Bot API, Stripe, TON RPC, R2). Schedulable from mutations via `ctx.scheduler.runAfter`. **Not auto-retried** — hence the outbox.
- **httpActions** — HTTP entry points: Telegram webhook, `stripe/webhook`, TON webhook, `tma/auth`, R2 presign, entitlement download. **An action/httpAction has no `ctx.db`** — all reads/writes delegate to `ctx.runQuery` / `ctx.runMutation`. `httpAction` takes `(ctx, request)` only, no args validator.
- **Scheduled functions / crons** — abandoned-cart scan, reservation-expiry sweep, back-in-stock alerts, outbox drain, nightly inventory consistency.

## Identity (unresolved — see SPEC open question)

Three patterns on the table: stateless-per-request (`Authorization: tma <initDataRaw>` each call), server session token, or a hybrid short-lived (30–60 min) Convex JWT minted by `tmaAuth` with silent refresh. Replay protection + `auth_date` expiry enforced regardless.

## Repo layout

```
root/
  app/                      # Next.js App Router
    page.tsx                # Mini App storefront entry
    owner/{page,products,orders,settings}   # gated owner dashboard
    api/tma-auth/route.ts   # proxy to Convex httpAction
  convex/
    schema.ts http.ts auth.ts carts.ts orders.ts payments.ts
    products.ts cron.ts media.ts telegram.ts
    tracking.ts fulfillment.ts            # lifecycle additions
  lib/{tmaClient,convexClient,analytics}.ts
  lib/sentry.{client,server}.config.ts
  public/  styles/globals.css
  .env.example  README.md
```

## Environment variables

`CONVEX_SITE_URL`, `NEXT_PUBLIC_CONVEX_URL`; `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME`; `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`; `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`; `TONCENTER_API_KEY`, `TON_RECEIVE_ADDRESS`; `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `SENTRY_DSN`; `OWNER_DASHBOARD_PASS_HASH`, `OWNER_TOTP_SECRET`. All via env, never committed.

## Setup runbook (summary)

1. **BotFather** — `/newbot`, get token; Configure Mini App URL (tunnel in dev, Vercel in prod); set Menu Button; register commands incl. mandatory `/paysupport`.
2. **Convex** — `npx convex dev`; set `NEXT_PUBLIC_CONVEX_URL`.
3. **Tunnel** — `ngrok`/`cloudflared` to expose Convex httpActions/Next routes to Telegram webhooks; register webhook (BotFather `setwebhook` or `convex-telegram` `setupWebhook`).
4. **Payments** — enable Stars on the bot; Stripe keys + webhook → Convex httpAction; TON API key + receive address.
5. **Deploy** — Vercel (Next) + `npx convex deploy`; set env; run `setupWebhook` once.

## Observability wiring

PostHog: wrap app in provider, capture `$pageview` + commerce events attributed to Telegram user id + shop id; proxy `/ingest`. Sentry: `@sentry/nextjs` wizard for App Router; log backend/action failures (external-API errors) to Sentry/PostHog.

## Security & ops conventions

- Strict finite-state machines for order and shipment transitions; reject invalid jumps; audit every transition.
- Rate-limit expensive ops (e.g. `checkout.createOrder`) — mechanism unresolved (auditLog counters vs dedicated table; see SPEC open question).
- RMA modeled with a dedicated table referencing orders/items; approved RMAs create reversing ledger entries + refund payments.
