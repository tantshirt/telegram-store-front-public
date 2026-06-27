# Architecture Diagrams

All diagrams for the contract live here (per spec convention: the SPEC kernel holds prose only).

## High-level architecture

```mermaid
flowchart TD
  subgraph Telegram
    U[User in Telegram App]
    B[Bot]
    TMA[Mini App WebView]
  end

  subgraph Web
    Next[Next.js 15 Frontend\nTMA UI + Owner Dashboard]
  end

  subgraph Backend[Convex Backend]
    DB[(Convex DB)]
    Q[Queries]
    M[Mutations]
    A[Actions]
    H[httpActions]
    S[Scheduled Functions / Crons]
  end

  subgraph External
    TGAPI[Telegram Bot API\nStars, updates]
    R2[(Cloudflare R2)]
    Stripe[Stripe / PSP]
    TON[TON RPC / Toncenter]
    PostHog[PostHog]
    Sentry[Sentry]
  end

  U <--> B
  U <--> TMA
  TMA <--> Next
  Next <--> DB
  Next <--> Q
  Next --> M

  H <--> TGAPI
  A <--> TGAPI
  A <--> Stripe
  A <--> TON
  A <--> R2

  DB <--> S

  Next --> PostHog
  Next --> Sentry
  A --> PostHog
  A --> Sentry

  B <--> TGAPI
  TGAPI --> H
```

## Sequence — user init (Mini App launch)

```mermaid
sequenceDiagram
  participant TG as Telegram App
  participant MA as Mini App (Next.js)
  participant CV as Convex httpAction
  participant DB as Convex DB

  TG->>MA: Open Mini App with initData (tgWebAppData)
  MA->>MA: Read initData via @tma.js / WebApp API
  MA->>CV: POST /api/tma/auth (Authorization: tma <initDataRaw>)
  CV->>CV: Validate HMAC-SHA256 with bot token (WebAppData)
  CV->>CV: Check auth_date freshness, replay cache
  CV->>DB: Upsert user (by Telegram user id)
  CV-->>MA: { userId, sessionToken? }
  MA->>DB: Open live queries with Convex client (useQuery/useMutation)
```

## Sequence — Stars top-up (credit ledger)

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Mini App
  participant B as Bot
  participant TG as Telegram
  participant CV as Convex
  participant DB as Convex DB

  U->>MA: Tap "Top up credits"
  MA->>CV: POST /payments/stars/topup (amount)
  CV->>B: Bot API createInvoiceLink(currency=XTR, prices)
  CV-->>MA: invoiceLink
  MA->>TG: WebApp.openInvoice(invoiceLink)
  TG->>U: Stars purchase UI
  TG->>B: pre_checkout_query
  B->>CV: webhook /telegram/webhook (pre_checkout_query)
  CV->>DB: Validate availability, mark pending
  CV->>B: answerPreCheckoutQuery(ok=true)
  TG->>B: successful_payment
  B->>CV: webhook (successful_payment)
  CV->>DB: Idempotent credit ledger: +credits, record payment
  CV->>U: Bot DM: "Top-up successful"
```

## Sequence — digital goods checkout with Stars

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Storefront
  participant CV as Convex
  participant DB as Convex DB
  participant B as Bot
  participant TG as Telegram

  U->>MA: Add product to cart
  MA->>CV: mutation.cart.addItem
  CV->>DB: Upsert cart + cartItems
  MA->>DB: useQuery cart, auto-updates totals

  U->>MA: Tap MainButton "Pay with Stars"
  MA->>CV: POST /checkout/digital (cartId)
  CV->>DB: Validate inventory, discounts, total
  CV->>B: createInvoiceLink(currency=XTR, payload=orderId)
  CV-->>MA: invoiceLink
  MA->>TG: openInvoice(invoiceLink)

  TG->>B: pre_checkout_query
  B->>CV: webhook
  CV->>DB: Check order still valid, hold inventory
  CV->>B: answerPreCheckoutQuery(ok=true)

  TG->>B: successful_payment
  B->>CV: webhook (successful_payment)
  CV->>DB: Idempotent finalize order, mark paid, create payment row, release inventory
  CV->>U: Bot DM with digital fulfillment (link / file / license)
  MA->>DB: Live order status query updates to "Paid"
```

## Sequence — physical goods checkout via Stripe

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Storefront
  participant CV as Convex
  participant DB as Convex DB
  participant Stripe as Stripe

  U->>MA: Checkout physical cart (shipping address, etc.)
  MA->>CV: mutation.checkout.createPhysicalOrder
  CV->>DB: Validate inventory, shipping, total; create order (status="pending_payment")
  CV->>Stripe: action.stripe.createCheckoutSession(orderId, amount)
  Stripe-->>CV: checkoutUrl
  CV-->>MA: { checkoutUrl }
  MA->>Stripe: Open external Stripe Checkout (in Mini App browser)
  Stripe->>U: Card payment UI
  Stripe->>CV: webhook /stripe/webhook (payment_intent.succeeded)
  CV->>DB: Idempotent finalize order, record payment, update inventory
  CV->>U: Optional Telegram bot DM "Order confirmed"
  MA->>DB: Live order status moves to "paid" / "processing"
```

## Sequence — TON payment flow

```mermaid
sequenceDiagram
  participant U as User
  participant MA as Storefront
  participant CV as Convex
  participant DB as Convex DB
  participant TON as Toncenter / TonAPI

  U->>MA: Choose "Pay with TON"
  MA->>CV: POST /checkout/ton (orderId)
  CV->>DB: Create payment record (status="pending", tonAddress/comment)
  CV-->>MA: { tonAddress, amount, comment/paymentId }
  U->>TON: Send TON to address with memo/comment

  loop monitor
    CV->>TON: action.ton.pollTransactions(tonAddress, lastLt)
    TON-->>CV: Transactions list
    CV->>CV: Match incoming tx by amount + comment
  end

  CV->>DB: Mark payment succeeded (idempotent), finalize order
  CV->>U: Bot DM "TON payment received, order confirmed"
```

## Sequence — fulfillment & tracking

```mermaid
sequenceDiagram
  participant O as Owner (Dashboard)
  participant CV as Convex
  participant DB as Convex DB
  participant OB as Outbox cron
  participant B as Bot
  participant C as Customer (Mini App)

  O->>CV: updateShipment(orderId, status="dispatched", trackingUrl)
  CV->>DB: upsert shipment + append shipmentEvent
  CV->>DB: derive + patch order.status -> "shipped"
  CV->>DB: enqueue notificationsOutbox(shipment_update)
  C->>DB: useQuery getOrderTracking (live) -> stepper + timeline update
  OB->>DB: claim pending notification
  OB->>B: sendMessage("Out for delivery — track: <link>")
  B->>C: Bot DM with tracking link
  O->>CV: updateShipment(status="delivered", proofOfDeliveryUrl)
  CV->>DB: append event + derive order.status -> "completed"
  C->>DB: live timeline shows "Delivered" + photo
```

## Order state machine (with cancellation & returns)

```text
pending_payment ──► paid ──► processing ──► shipped ──► completed
       │             │           │             │
       │             ├─► cancelled (pre-dispatch, auto-refund)
       │             └─► refunded (post-payment)
       └─► (expired) ─► cancelled

shipped ──► (delivery failed) ──► processing  (retry)
        └─► returned ──► refunded

completed ──► return_requested ──► returned ──► refunded   (RMA window)
```

Implemented as an explicit allowed-transition map checked in every order mutation; every transition writes `auditLog`. The shipment machine (`pending → dispatched → in_transit → out_for_delivery → delivered`, with `failed`/`returned`/`cancelled` side exits) is enforced separately and drives the derived order status.
