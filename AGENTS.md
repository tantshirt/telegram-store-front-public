# AGENTS.md — the complete briefing

> **You are an AI coding agent (Claude Code, Cursor, etc.) working on this repo. Read this file completely before touching anything.** It is the single, plain-language + technical map of how the whole system is wired and how to set it up the same way it was built. Companion docs: [`README.md`](README.md) (human quick-start), [`PRODUCT.md`](PRODUCT.md) (what the product must do — the correctness contract), [`DESIGN.md`](DESIGN.md) (the visual system), [`CONTRIBUTING.md`](CONTRIBUTING.md), [`SECURITY.md`](SECURITY.md).
>
> If the person you're helping is **not a developer**, that's fine — this document is written so you can translate it for them. Explain the *why*, not just the command.

---

## 1. What this product is

**Telegram Store Front** is an open-source, self-hostable **Telegram Mini App storefront skeleton**. Clone it, configure it, and take a real payment inside Telegram in minutes. It is *production-shaped, not production-complete* — the hard parts that bite real commerce are already correct; the last-mile hardening (your IdP, your live keys, your legal) is deliberately left to the adopter.

It has **two faces**, one codebase:

1. **The buyer Mini App** — a shopper opens your bot in Telegram, launches the Mini App, browses the catalog, and pays **without leaving the chat**. Digital goods settle with **Telegram Stars**; physical goods settle on-chain with **TON**. The buyer then tracks fulfillment live.
2. **The owner dashboard** — a passcode + TOTP gated back office (`/owner`) where the merchant manages the catalog, works the dispatch queue, posts tracking, and issues refunds.

**One shop per deployment** in v1 (the `shops` table holds a single merchant context). Multi-shop is a future model.

---

## 2. The golden rule

> **Money state and access are granted only by the server, only after a payment is verified. The client never decides that an order is paid, that stock is committed, or that a digital asset may be downloaded.**

Concretely:
- Fulfillment happens **only** inside Convex, triggered by a **verified** payment signal — the Stars webhook (secret-token checked) or the TON watcher (on-chain match). Never from a client callback.
- The Telegram Mini App reads `initData` and sends the **raw** string to the server for HMAC validation. `initDataUnsafe` is never trusted for anything security-relevant. See [`lib/tma.ts`](lib/tma.ts), [`convex/initData.ts`](convex/initData.ts).
- Every money/inventory write is **idempotent**. A webhook retry, a double-poll, or a re-submitted form must not double-credit, double-ship, or oversell. The `payments` table dedupes on `idempotencyKey = "<rail>:<externalId>"`.

When you add a feature, ask: *"If this fires twice, or a malicious client calls it directly, what happens?"* If the answer isn't "nothing bad," it's not done.

---

## 3. Architecture at a glance

```
                        Telegram client (phone)
                                 │  launches Mini App at the BotFather "Mini App URL"
                                 ▼
        ┌──────────────────────────────────────────┐
        │   Next.js 15 App Router  (the frontend)   │   ← deployed to Vercel
        │   app/  components/  lib/                  │     tunnelled in dev (cloudflared)
        │   • renders storefront + owner dashboard  │
        │   • thin API proxy: app/api/tma-auth      │
        └───────────────┬──────────────────────────┘
                        │  reactive queries/mutations (Convex client)
                        │  + POST /tma/auth (session mint)
                        ▼
        ┌──────────────────────────────────────────┐
        │   Convex  (the backend — source of truth) │   ← convex/ , its own deployment
        │   • DB + reactive queries/mutations       │
        │   • httpActions  (convex/http.ts)         │
        │   • crons        (convex/crons.ts)        │
        │   • all SECRETS live in Convex env        │
        └───────┬───────────────────────┬──────────┘
                │                        │
   bot webhook  │                        │  outbound polling
   (Stars)      ▼                        ▼
        Telegram Bot API          TON blockchain (toncenter)
        successful_payment        watcher matches by memo
```

**Two public URLs, on purpose** (the single most common setup confusion):

| URL | Points at | Set where | Purpose |
|---|---|---|---|
| **Mini App URL** | your **tunnelled Next frontend** (`localhost:3000` in dev) | BotFather → Bot Settings → Mini App | Loads the storefront UI *inside* Telegram |
| **Bot webhook** | your **Convex `.site` URL** | `setWebhook` API call | Receives `pre_checkout_query` + `successful_payment`. Public — **no tunnel needed**. |

**Authority — who owns what:**

| Concern | Owner | Why |
|---|---|---|
| Identity / sessions | Convex (`auth.ts`, `sessions` table) | Only the server can validate `initData` and mint a session |
| Catalog & inventory | Convex (`products.ts`, `physical.ts`) | Availability and reservations must be transactional |
| Payment finality | Convex webhook / TON watcher | Client callbacks are advisory only |
| Fulfillment / entitlements | Convex (`fulfillment.ts`, `refunds.ts`) | Grants are revocable server state |
| Rendering & interaction | Next.js (`app/`, `components/`) | Presentation only — never authority |
| Secrets | Convex env | The browser must never see the bot token / API keys |

---

## 4. Tech stack & where things live

Next.js 15 (App Router) · React 19 · Tailwind v4 · **Convex** (reactive backend) · Telegram Mini App · Telegram **Stars** + **TON Connect** · **Bun** (runtime + package manager) · PostHog + Sentry (optional).

```
app/                  Next.js App Router (the UI — buyer + owner)
  page.tsx              storefront home (catalog)
  product/[id]/         product detail
  cart/  checkout/      buyer cart → checkout
  order/[id]/  orders/  live order tracking + history
  owner/                owner dashboard (passcode + TOTP gated)
  api/tma-auth/route.ts thin proxy: forwards initData to Convex, sets the HttpOnly cookie
  layout.tsx globals.css  app shell + the "Aurora" design tokens (see DESIGN.md)

components/
  ui/                   presentational primitives
  owner/                owner-dashboard components

lib/
  tma.ts                Telegram WebApp client (raw initData, openInvoice, theme signal)
  cart.tsx              client-side cart state (React context)
  env.ts                client env validation
  analytics.ts          PostHog wrapper (no-op if unconfigured)
  buyer.ts orderStatus.ts upload.ts  buyer helpers / status derivation / image upload

convex/                 THE BACKEND — source of truth. See §6 for the data model.
  schema.ts             tables + indexes (start here)
  http.ts               HTTP routes: /tma/auth, /telegram/webhook
  auth.ts initData.ts   buyer auth: validate initData → mint session
  owner.ts totp.ts      owner auth: passcode + TOTP
  products.ts           catalog queries/mutations
  orders.ts             order lifecycle + gapless order numbers
  payments.ts           Stars pre-checkout + exactly-once fulfillment + auto-refund queue
  telegram.ts telegramWebhook.ts payload.ts   bot API calls, webhook handler, signed payloads
  ton.ts                TON watcher (polls toncenter, matches by memo)
  physical.ts           inventory reservations (anti-oversell)
  fulfillment.ts        digital grants + shipment-derived order status
  refunds.ts            Stars auto-refund + TON manual refund
  notifications.ts      transactional outbox (reliable buyer DMs)
  providerPacks.ts      region/currency/courier/tax seam (generic | sea | ton)
  crons.ts              scheduled jobs (see §11)
  seed.ts               `seed:hello-store` demo data
  analytics.ts          server-side PostHog events
  *.test.ts             convex-test + Vitest — the correctness proof
  _generated/           Convex codegen (DO NOT edit by hand)
```

> Convex codegen + AI guidelines live in `convex/_generated/`. **Before writing any Convex code, read `convex/_generated/ai/guidelines.md`** — it overrides training-data assumptions about Convex APIs. (This is also why root [`CLAUDE.md`](CLAUDE.md) exists.)

---

## 5. The data model

Source of truth: [`convex/schema.ts`](convex/schema.ts). Single shop per deployment.

| Table | Purpose | Notable fields / indexes |
|---|---|---|
| `shops` | The one merchant context | `currency`, `providerPack`, `tonWallet` |
| `users` | Buyers, by Telegram identity | `telegramId` · `by_telegram_id` |
| `sessions` | Short-lived buyer sessions (~60 min) | opaque `token`, `expiresAt` · `by_token` |
| `owners` / `ownerSessions` | Owner auth (reserved; v1 verifies vs Convex env) | `passcodeHash`, `totpSecret` |
| `rateLimits` | Fixed-window counters (NFR) | keyed by action |
| `products` | Catalog. `type` (`digital`/`physical`) drives the rail | images are `_storage` ids → signed URLs; `digitalAsset` payload |
| `variants` | Per-product options + `inventory` | `by_product` |
| `carts` / `cartItems` | Live cart (single-rail enforced in mutation) | `by_shop_user` / `by_cart` |
| `reservations` | Anti-oversell holds. availability = inventory − Σ active | `status` active/committed/released · `by_variant_status` |
| `orders` | The order. `status` machine; snapshot `lines`; gapless `orderNumber` | TON binding: `paymentMemo`, `tonAmountNano`, `paymentExpiresAt` · `by_payment_memo` |
| `payments` | Money movement, **deduped** | `idempotencyKey = "<rail>:<externalId>"` · `by_idempotency_key` |
| `refundJobs` | Durable Stars auto-refund retry queue | `by_status_next` |
| `tonWatchCursor` | Per-wallet (lt, hash) so the poller resumes | `by_wallet` |
| `tonUnmatchedPayments` | Quarantine: inbound TON with no valid order | never auto-credited |
| `shipments` | Physical fulfillment unit; **order status derives from this** | `events[]` timeline · `by_order` |
| `grants` | Digital entitlement, **revocable on refund** | `status` active/revoked · `by_user` |
| `notifications` | Transactional outbox for buyer DMs | `status` queued/sent/failed · `by_status_next` |
| `auditLog` | Every sensitive mutation | `by_shop` |
| `counters` | Gapless per-shop sequences (order numbers) | `by_shop_name` |

---

## 6. Authentication (two subsystems)

**A. Buyer — Telegram-native.** No login screen. Flow:

1. The Mini App reads the **raw** `initData` from the Telegram WebApp ([`lib/tma.ts`](lib/tma.ts) `getInitDataRaw()`).
2. It POSTs that to the Next proxy [`app/api/tma-auth/route.ts`](app/api/tma-auth/route.ts), which forwards to the Convex httpAction `POST {CONVEX_SITE_URL}/tma/auth`.
3. [`convex/auth.ts`](convex/auth.ts) `tmaAuth` validates the HMAC + freshness (24h window) via [`convex/initData.ts`](convex/initData.ts), rate-limits per `telegramId`, then upserts the user and mints a **60-minute opaque session token**.
4. The Next proxy stores it as an **HttpOnly cookie**. Reactive queries gate on it via `requireBuyer`.

Tampered / expired / replayed `initData` → 401, no session. Expired sessions re-auth silently. Cleanup cron prunes expired rows.

**B. Owner — passcode + TOTP.** The `/owner` dashboard verifies against Convex env `OWNER_DASHBOARD_PASS_HASH` (sha256 or salted PBKDF2) + `OWNER_TOTP_SECRET` ([`convex/owner.ts`](convex/owner.ts), [`convex/totp.ts`](convex/totp.ts)). **This is a skeleton — §13 says replace it with a real IdP before taking real money.**

---

## 7. Money flow #1 — Telegram Stars (digital rail)

For `type: "digital"` products. Stars settle natively in Telegram.

1. Buyer taps buy → server creates an `order` (`pending_payment`) with a short random `paymentNonce`, and builds a **signed invoice payload** ([`convex/payload.ts`](convex/payload.ts)) binding `orderId` + `nonce`.
2. Client opens the native invoice via `openInvoice()` ([`lib/tma.ts`](lib/tma.ts)).
3. Telegram calls the **webhook** ([`convex/telegramWebhook.ts`](convex/telegramWebhook.ts)) at `{CONVEX_SITE_URL}/telegram/webhook`. Every request is rejected unless its `x-telegram-bot-api-secret-token` equals `TELEGRAM_WEBHOOK_SECRET` (NFR-10).
   - `pre_checkout_query` → verify the signed payload + order state, answer within Telegram's ~10s window.
   - `successful_payment` → verify payload, then `payments.fulfillStars` marks the order paid **exactly once** (dedupe `stars:<charge_id>`), issues the `grant`, and enqueues the confirmation notification.
4. `/paysupport` (mandatory for Stars sellers) is handled in the webhook — it lists the buyer's recent orders.

Refunds: automatic via the `refundJobs` queue (`payments.drainAutoRefunds` cron); a refund **revokes the grant**.

## 8. Money flow #2 — TON (physical rail, on-chain)

For `type: "physical"` products. **There is no inbound webhook for TON** — payment is detected by polling.

1. Checkout takes a shipping address (validated by the Provider Pack), reserves stock (§9), and creates an `order` bound to an exact `tonAmountNano`, a unique `paymentMemo`, and a `paymentExpiresAt` window.
2. The app shows the shop's `tonWallet`, the exact amount, and the required memo (TON Connect or manual send).
3. The **watcher cron** `ton.watch` ([`convex/ton.ts`](convex/ton.ts), every 20s) polls toncenter for inbound transactions to the wallet, resuming from `tonWatchCursor`. It matches a tx to an order **by memo + amount**, marks the payment succeeded **exactly once** (dedupe `ton:<tx_hash>`), commits the reservation, and finalizes the order.
4. Inbound TON with no valid order (wrong/absent memo, or paid after settlement) goes to `tonUnmatchedPayments` **quarantine** — never auto-credited, surfaced to the owner. `ton.expireTonOrders` releases stock for windows that lapse.

Refunds are **manual** on this rail (`payerTonAddress` is recorded for an on-chain send back).

## 9. Inventory — anti-oversell reservations

`availability = variant.inventory − Σ(active reservations)`. A checkout takes a short-lived `active` hold; payment **commits** it (no second decrement); an unpaid hold **releases** on the `releaseExpiredReservations` cron. Concurrent checkouts for the last unit yield exactly one paid order. Logic in [`convex/physical.ts`](convex/physical.ts), proven in `physical.test.ts`.

## 10. Notifications — transactional outbox

Buyer DMs are **never fire-and-forget**. A sensitive mutation enqueues a `notifications` row in the same transaction; the `drain notification outbox` cron sends it via the Bot API with retry/backoff. A transient Telegram API failure is retried, not lost. See [`convex/notifications.ts`](convex/notifications.ts).

## 11. Cron jobs

Source: [`convex/crons.ts`](convex/crons.ts).

| Schedule | Job | Purpose |
|---|---|---|
| every 60s | `notifications.drain` | Send queued buyer DMs (retry) |
| every 60s | `payments.drainAutoRefunds` | Process the Stars refund queue |
| every 60s | `physical.releaseExpiredReservations` | Free stock from unpaid holds |
| every 60s | `ton.expireTonOrders` | Expire lapsed TON payment windows, release stock |
| every 20s | `ton.watch` | Poll the shop wallet, fulfill matching TON payments |
| every 15m | `auth.cleanupExpiredSessions` | Prune expired buyer sessions |

## 12. Provider Packs (the localization seam)

A **Provider Pack** localizes the skeleton — `currency`, `deliveryFee`, `taxLine`, `courierPresets`, `validateAddress` — behind the interface in [`convex/providerPacks.ts`](convex/providerPacks.ts). Core checkout/fulfillment depends only on the interface, never a specific pack. Three ship: `generic` (USD, flat fee, no tax), `sea` (THB, VAT 7% line, local couriers), `ton` (native TON). Set a shop's `providerPack` field to switch. **Adding a pack is the expected community contribution** — see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## 13. Observability

PostHog (product analytics) + Sentry (errors), both **optional and no-op when unconfigured** — client wrapper [`lib/analytics.ts`](lib/analytics.ts), server events [`convex/analytics.ts`](convex/analytics.ts). Configure with `NEXT_PUBLIC_POSTHOG_KEY` / `NEXT_PUBLIC_POSTHOG_HOST` (client) and `SENTRY_DSN` (Convex env).

---

## 14. Environment variables

Config lives in **two places** — this is the #2 setup gotcha. Source of truth: [`.env.example`](.env.example).

**`.env.local` (the Next app — auto-written by `bunx convex dev`):**
- `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` — the two Convex URLs (the only ones the browser needs)
- `NEXT_PUBLIC_TONCONNECT_MANIFEST_URL` *(optional)* — defaults to `<origin>/tonconnect-manifest.json`
- `NEXT_PUBLIC_POSTHOG_KEY` / `NEXT_PUBLIC_POSTHOG_HOST` *(optional)*

**Convex env (all SECRETS — set with `bunx convex env set KEY value`):**
- **Required:** `TELEGRAM_BOT_TOKEN` (BotFather), `TELEGRAM_WEBHOOK_SECRET` (random; the **same** value you pass to `setWebhook`)
- **Optional:** `TON_API_ENDPOINT` / `TON_API_KEY` (toncenter), `SENTRY_DSN`, owner auth `OWNER_DASHBOARD_PASS_HASH` / `OWNER_TOTP_SECRET` / `OWNER_PASS_SALT`

Why split? The bot token, webhook secret, and payment keys are used by Convex functions (auth, payments, the webhook) — **not the browser** — so they belong in the Convex environment, never in a client-readable `.env`. **Never commit real secrets.**

## 15. Setting it up from scratch

The exact recipe (also in [`README.md`](README.md) Quick start):

0. Create a bot with **@BotFather** (`/newbot`), copy the token.
1. `bun install`
2. `bunx convex dev` — provisions the dev deployment, writes `NEXT_PUBLIC_CONVEX_*` into `.env.local`. **Leave it running.**
3. `bunx convex env set TELEGRAM_BOT_TOKEN <token>` and `bunx convex env set TELEGRAM_WEBHOOK_SECRET "$(openssl rand -hex 16)"` (note the secret).
4. Point the bot's payment webhook at Convex (no tunnel):
   ```bash
   curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     --data-urlencode "url=<CONVEX_SITE_URL>/telegram/webhook" \
     --data-urlencode "secret_token=<WEBHOOK_SECRET>" \
     --data-urlencode 'allowed_updates=["message","pre_checkout_query"]'
   ```
5. `bun run seed:hello-store` — seed the demo shop (first order #1001).
6. `bun dev` — run the frontend.
7. `bun run tunnel` (new terminal) — expose `localhost:3000`; set that https URL as the **Mini App URL** in BotFather.
8. Open the bot in Telegram, launch the Mini App, buy the digital product with Stars.

> 💸 Real Stars cost real money. The seed items are 30/50 ⭐ — for cheap testing, lower a product's `price` to `1` in `convex/seed.ts` or the Convex dashboard.

## 16. Running, building, testing

```bash
bun dev                  # Next dev server (frontend)
bun run dev:backend      # convex dev (backend) — usually already running
bun test                 # vitest run — the correctness suite (convex/*.test.ts)
bun run typecheck        # tsc --noEmit  (also `bun run lint`)
bun run build            # next build
bun run seed:hello-store # seed demo data
```

The `*.test.ts` files (convex-test + Vitest) are the correctness proof: exactly-once fulfillment, no oversell, validated `initData`, verified webhooks, transactional outbox. **If you touch a money/inventory/auth path, these must stay green and new behavior needs a test.**

## 17. Deployment

- **Backend:** `bunx convex deploy` (a production Convex deployment). Set every required Convex env var on prod (`bunx convex env set … --prod`). Re-run `setWebhook` against the **prod** `.site` URL with a fresh secret.
- **Frontend:** deploy `app/` to Vercel. Set `NEXT_PUBLIC_CONVEX_URL` / `NEXT_PUBLIC_CONVEX_SITE_URL` to the prod deployment. Set the BotFather Mini App URL to the Vercel domain.
- Before real money, complete the **Production readiness** checklist in the README (own IdP, live keys, prod webhooks, legal/compliance, hardening).

## 18. Rules & gotchas for you, the AI

- **Never fulfill, grant, or mark-paid from the client.** Money/access state is server-only, after a verified signal. (§2)
- **Idempotency is mandatory** on any money/inventory write. Reuse the `idempotencyKey` / reservation / counter patterns already in `payments.ts` / `physical.ts`. Assume every webhook and poll can fire twice.
- **Read `convex/_generated/ai/guidelines.md` before writing Convex code.** It overrides training-data Convex habits. Never hand-edit `convex/_generated/`.
- **Keep the core Provider-Pack-agnostic.** Currency/courier/tax/region specifics go in a pack, never hard-coded in checkout or fulfillment.
- **Two URLs, two env locations.** Most "it doesn't work" reports are a webhook pointed at the tunnel instead of the Convex `.site` URL, or a secret set in `.env` instead of Convex env. (§3, §14)
- **Trust only raw `initData`** validated server-side; never `initDataUnsafe`.
- **Run `bun test` + `bun run typecheck`** before declaring a change done; add a test for new money/inventory behavior.
- **The shop is singular (v1).** Don't assume multi-tenancy.
- **Some capabilities in `PRODUCT.md` are spec'd but not yet wired** (e.g. Stripe card rail, internal credit wallet, discount codes). Check the code before claiming a feature exists — `README.md` "What's built (v1)" is the real shipped scope.

## 19. Glossary

- **initData** — signed payload Telegram hands a Mini App identifying the user. Validated by HMAC server-side; the **raw** string is the only trustworthy form.
- **Mini App** — a web app rendered inside the Telegram client (the storefront UI).
- **Stars** — Telegram's native digital currency; settles digital goods via the bot payment webhook.
- **TON** — the Open Network blockchain; settles physical goods on-chain, detected by a polling watcher (no webhook).
- **memo / comment** — the text attached to a TON transfer; how the watcher matches an inbound payment to an order.
- **idempotency key** — `"<rail>:<externalId>"`; makes a payment write safe to retry.
- **reservation** — a short-lived inventory hold preventing oversell; committed on payment, released on expiry.
- **grant** — a revocable digital entitlement issued on a paid digital order.
- **outbox** — the `notifications` table; buyer DMs are enqueued transactionally and drained with retry.
- **Provider Pack** — the currency/courier/tax/address interface that localizes the skeleton without core changes.
- **httpAction** — a Convex HTTP endpoint (served at the `.site` URL); used for `/tma/auth` and `/telegram/webhook`.
- **owner dashboard** — the `/owner` back office (passcode + TOTP); skeleton auth, replace with an IdP for production.
