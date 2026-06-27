# Payment Rails

Three rails plus an internal credit ledger. The product type decides the rail; Telegram policy is the hard boundary (see SPEC constraints).

## Rail decision matrix

| Product type | Recommended rail(s) | Notes |
|---|---|---|
| Pure digital good (ebook, template, license) | **Stars (XTR)**; or internal credits backed by Stars | Card-only for digital can violate app-store policy. Deliver via bot DM / in-app download after `successful_payment`. |
| Digital subscription / channel access | Stars recurring (`subscription_period`) or one-off access pass | Access managed in Convex. *(Recurring design is an open question.)* |
| In-app digital credits | Stars top-up → internal credit ledger | No user cash-out; seller withdraws via Fragment. |
| Physical product | **Stripe / PSP** (card); optional local COD | Never charge physical goods with Stars. |
| Mixed basket (digital + physical) | **Split into two orders** — one Stars, one Stripe | Simpler compliance + accounting. |
| Crypto-native digital sale | TON (optional) or Stars | Show on-chain confirmation + disclaimer. |

## Telegram Stars (XTR)

- `currency="XTR"` in Bot Payments. Digital goods only. *[verified]*
- Flow: `createInvoiceLink` (or `sendInvoice`) → `WebApp.openInvoice()` → answer `pre_checkout_query` (≤~10s, against loaded state) → process `successful_payment` (carries `telegram_payment_charge_id`, `currency`, `total_amount`, `invoice_payload`).
- **Fulfill only on `successful_payment`**, never on pre-checkout. Pre-checkout only authorizes.
- `invoice_payload` ~1–128 bytes → compact **signed** token (`{t:"order", id, n:nonce}`); decode + verify before trusting the order id.
- Refunds: `refundStarPayment`.
- `/paysupport` handler is **mandatory** — looks up recent orders, explains refund path.

## Internal credit / ledger

- Stars purchase → ledger `credit` (`source: stars_topup`). Spend on digital → `debit` (`source: order_spend`) + `payments` row rail `internal_credits`.
- Double-entry flavor: per order, a user debit + a shop credit (+ optional platform-fee row); store `balanceAfter` for fast reads.
- Refunds post opposite-type entries referencing the original payment.
- 1 Star = N credits allowed for flexible cross-currency pricing.

## TON rail (optional, unresolved design)

Two designs (pick one — SPEC open question):
- **Single address + memo/comment** — one address; buyer includes an order-specific comment; poller (`action.ton.pollTransactions` with `lastLt` cursor via Toncenter/TonAPI) matches by **amount + comment**.
- **Unique address per order** — derive a subwallet per order, match by address; more robust, needs consolidation sweeps.

Educate the buyer in-app: show the exact comment; warn that omitting it delays/fails auto-recognition. Mark succeeded only on a matched, non-bounced tx.

## Stripe (physical)

`orders.status="pending_payment"` → `action.stripe.createCheckoutSession` → open hosted Checkout in the Mini App browser → `payment_intent.succeeded` webhook finalizes idempotently. Card data never touches the app. Refunds via Stripe refund API → update `payments` + ledger.

## Idempotency pattern (all rails)

`payments` table indexed on `(rail, externalId)` and `idempotencyKey`. On any webhook:
1. Compute `idempotencyKey` (`stars:<charge_id>`, `stripe:<payment_intent>`, `ton:<tx_hash>`).
2. In a mutation, look up by key; if already `succeeded`/`refunded`, exit early.
3. Else insert/advance the payment, apply order + ledger + inventory changes in the same mutation, set `succeeded`.

Convex mutations run exactly-once (retried only on internal error), so this absorbs webhook retries and duplicate external events.

## Payouts & settlement economics

- **Stars** → Telegram balance → withdraw to TON via **Fragment, ~21-day hold**; mobile-acquired Stars carry a large IAP fee (≈⅓). **Show owners net-of-fee, never gross.** *[verified]*
- **Stripe** → bank on Stripe's rolling, country-dependent schedule; storefront just records `payments`.
- **TON** → lands directly in the shop wallet (instant, self-custody, volatile; reconciliation is on you).

`payouts` table reconciles each rail's settlement against `payments` (gross / fee / net / availableAt).
