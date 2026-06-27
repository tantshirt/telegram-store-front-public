# Adversarial Commerce/Payments Review — Telegram Store Front PRD

**Reviewer stance:** cynical e-commerce + payments engineer. This is a real-money OSS skeleton whose entire pitch is "we got the hard correctness parts right." That raises the bar: a money-safety hole here ships to every adopter. Findings below are ordered by severity.

**Scope reviewed:** `prd.md` + `addendum.md` (dated 2026-06-26).

**Overall verdict:** **Request changes before "correctness-first" claim is defensible.** The idempotency/reservation/refund model closes the *advertised* races (duplicate webhook of the **same** charge, concurrent last-unit checkout) but leaves several adjacent money-loss races open. The most serious are structural: (a) webhook authenticity is never mandated as a requirement, (b) idempotency is keyed per-external-charge not per-order so two distinct charges for one order are not deduped, (c) the reservation TTL vs. real card-checkout latency race can oversell or strand a paid order, and (d) external money-moving side-effects (refunds) run in non-transactional Convex actions with no outbox equivalent. For a project whose headline is "no double-charge, no oversell," these are launch blockers, not v2 polish.

---

## CRITICAL

### C-1. Webhook authenticity is never a requirement → free fulfillment via forged webhook
- **Where:** FR-7, FR-8, FR-10, NFR-1, NFR-3, §10 Security; addendum §D.
- **Scenario:** `payment_intent.succeeded` (Stripe) and the Telegram payment webhook land on public `httpAction` endpoints. The PRD mandates `initData` validation (NFR-3, FR-1) in detail but contains **no FR/NFR requiring verification of the Stripe webhook signature or the Telegram webhook secret token** before a payment is processed. The secrets exist in the env list (`STRIPE_WEBHOOK_SECRET`, `TELEGRAM_WEBHOOK_SECRET`) and the addendum mentions `convex-telegram` "secret verification," but nothing in the contract *requires* it or makes it testable. An attacker who learns the public webhook URL POSTs a forged `payment_intent.succeeded` with a real order id → the order fulfills, inventory commits, goods ship, no money moved.
- **Fix:** Add a first-class NFR (peer of NFR-3): *"Every inbound payment/event webhook MUST be authenticated before any state change — Stripe via signature + `STRIPE_WEBHOOK_SECRET`, Telegram via the secret-token header — and rejected with no side effects on failure."* Make it a testable consequence on FR-7/FR-8 and a stress-suite case (SM-3).

### C-2. Idempotency is per-charge, not per-order → two distinct charges for one Order are a silent double-charge
- **Where:** FR-10 (key = `<rail>:<externalId>`), NFR-1; addendum §D.
- **Scenario:** The dedupe key is the external charge id (`stars:<charge_id>`, `stripe:<payment_intent>`). This correctly absorbs *retries of the same charge*. It does **not** stop *two different successful charges for the same Order*. Stars invoices created via `createInvoiceLink` are reusable/openable more than once; a buyer (or a double-tap, or a reopened invoice) can produce **two** `successful_payment` events with **different** `telegram_payment_charge_id`s for the same order. Each is a distinct Idempotency Key → both pass the dedupe → buyer charged twice, and depending on order-state guards either fulfilled twice or left with an un-refunded second charge. Same shape is possible with two Stripe Checkout sessions for one order.
- **Fix:** Add an **order-level paid guard** to the paying mutation: if the Order is already `paid`/terminal, a second *distinct* successful payment for it MUST be recorded and **auto-refunded** (enqueue a refund), never fulfilled. State this in FR-10 and add it to the SM-3 stress suite ("two distinct charges, one order ⇒ one fulfillment, second auto-refunded").

### C-3. Reservation TTL vs. real card-checkout latency → oversell or paid-but-no-stock
- **Where:** FR-9 (15-min default TTL), FR-7, NFR-2; addendum §C `inventoryReservations`.
- **Scenario:** Card flow: Order `pending_payment` created, Reservation held (15 min), PSP hosted Checkout opens. Hosted Stripe Checkout sessions live up to 24h; a buyer doing 3DS / opening a banking app / poor mobile network can blow past 15 minutes. The expiry sweep releases the Reservation; a second buyer grabs the unit and the inventory commits. The first buyer's payment **then** succeeds. On commit FR-9 says "stock is not decremented a second time" — but the hold no longer exists. Undefined behavior: either oversell (negative stock / two buyers, one unit) or a captured payment that can't be fulfilled. The advertised NFR-2 ("exactly one Order proceeds") is proven only for *concurrent checkout*, not for *expiry-straddles-payment*.
- **Fix:** (1) Specify commit-time reconciliation: on payment success, if the Reservation is missing/expired, re-check availability atomically; if no stock, do **not** fulfill — auto-refund and notify (ties to C-4/H-1). (2) Align the Reservation TTL with the PSP session expiry (set Checkout `expires_at` to the reservation TTL, or extend the hold to cover realistic 3DS latency). (3) Add a stress case: "reservation expires mid-payment ⇒ no oversell, paid order is refunded or honored, never silently lost."

### C-4. No requirement covering "payment captured but fulfilling mutation fails"
- **Where:** FR-10 ("single transactional mutation"), FR-13, FR-19; gap.
- **Scenario:** Money is captured by Telegram/Stripe *before* the fulfilling Convex mutation runs. If that mutation throws — variant deleted, reservation gone (C-3), order in an unexpected state, a bug, a constraint — the payment exists with no fulfilled order. Convex's exactly-once mutation guarantees the mutation doesn't *partially* apply, but it says nothing about the case where the mutation can never succeed. There is no compensating-action requirement (auto-refund or owner alert + dead-letter). The buyer paid and got nothing, silently.
- **Fix:** Add an FR/NFR: *"A terminal payment that cannot be fulfilled MUST land in a dead-letter/needs-attention state that (a) alerts the Owner and (b) is eligible for automated or one-click refund; it MUST NOT be silently dropped."* This is the payment-side analog of the Notification Outbox.

### C-5. No amount/currency match between the captured payment and the Order
- **Where:** FR-7, FR-8, FR-10; addendum §D.
- **Scenario:** Nothing requires the fulfilling handler to verify that the webhook's paid `total_amount`/`currency` equals the Order's expected total before fulfilling. Combined with reactive pricing (see H-3), a price edited mid-checkout, a minor-unit/rounding bug, or an XTR-vs-fiat confusion can fulfill an **underpaid** order. The FR-8 signed token carries only `{order id, nonce}` — not the amount — so the server never cross-checks what was charged against what was owed.
- **Fix:** Require: *"Fulfillment MUST verify captured amount and currency exactly match the Order's snapshotted total; mismatch ⇒ do not fulfill, flag for review, refund."* Bind amount into the order snapshot and validate at commit.

---

## HIGH

### H-1. Refunds run in non-transactional actions with no outbox → double-refund or stuck "refunded"
- **Where:** FR-17, NFR-1; addendum §A (actions are "not auto-retried"), §F.
- **Scenario:** The PRD correctly applies the transactional-outbox pattern to *notifications* (FR-19) precisely because Convex **actions aren't auto-retried**. But the **refund external call** (`refundStarPayment` / PSP refund) is exactly the same kind of side effect and gets no equivalent protection. If the external refund succeeds but the follow-up mutation marking `Payment.refunded` fails/crashes, a retry re-issues the external refund → **double refund** (real money out twice); or the order never flips and the buyer is told nothing. FR-17's "idempotent, no-op if already refunded" is enforced only by *internal* Order state, which the failure path is precisely what failed to write.
- **Fix:** Introduce a refund outbox / saga: record refund-intent transactionally first, drain via a retrying job, and use the **provider's** idempotency key (Stripe refund idempotency key; Stars per-charge refund is naturally single) so external retries are safe. State idempotency at the *provider* boundary, not just internal state.

### H-2. Product `type` (Rail) is read at checkout, not frozen → physical good sold via Stars (policy + money)
- **Where:** FR-6 (enforced at add-to-cart), FR-18 (owner CRUD of type), §10 Stars-digital-only.
- **Scenario:** FR-6 enforces single-Rail *when adding to cart*. Rail routing reads `product.type` *at checkout*. Owner edits a product `digital → physical` (or vice versa) via FR-18 while it sits in a cart / mid-checkout. TOCTOU: a physical item gets paid via Stars (direct Apple/Google policy violation that can get the bot banned) or a digital item routed to Card. Nothing freezes type or snapshots the Rail at Order creation.
- **Fix:** Snapshot `type`/Rail (and price — see H-3) onto the Order/line at `pending_payment` creation; re-validate single-Rail and digital-only invariants at checkout against the snapshot, not the live product. Reject if the product mutated.

### H-3. Price is reactive end-to-end → buyer can be charged a different price than shown
- **Where:** FR-5 ("Cart totals recompute reactively"), FR-2 (reactive price), FR-7/FR-8.
- **Scenario:** Cart recomputes live. Owner edits price between the buyer seeing the total and the invoice/charge. With no order-time price snapshot, the buyer can be charged more (or less) than the displayed/agreed total, and the invoice amount can drift from the cart. Couples with C-5 (no amount check).
- **Fix:** Snapshot line prices, delivery fee, and tax into the Order at creation; build the invoice from the snapshot; never re-derive the charge amount from live product docs.

### H-4. Pickup / in-person path is referenced but unspecified (in-scope, undefined transitions)
- **Where:** FR-14 ("pickup address + collection code"), FR-15 (dispatch only describes tracking/dispatched/delivered), addendum §E (`ready_for_pickup → processing`).
- **Scenario:** The buyer-facing tracking screen promises pickup + collection code, and the status map includes `ready_for_pickup`, but **no FR specifies** how an order enters `ready_for_pickup`, how the collection code is generated/validated, or how an in-person handoff transitions to `delivered`. FR-15 only describes attach-link / carrier-preset + advance. The pickup lifecycle is a v1-promised path with undefined transitions and no code-validation requirement (anyone with the order could claim pickup).
- **Fix:** Either explicitly defer pickup to v2 (and remove the collection-code UI from FR-14), or fully specify: how `ready_for_pickup` is set, collection-code generation + verification at handoff, and the legal transitions.

### H-5. `returned → refunded` order status with no actual refund → buyer sees "refunded," got no money
- **Where:** addendum §E mapping; FR-17; §6.2 (returns/RMA deferred to v2).
- **Scenario:** The shipment machine has a `returned` side-exit that maps to Order status `refunded`. But returns are deferred to v2 and refunds are a *separate* owner-initiated action (FR-17). So an order can display `refunded` to the buyer **without any money being returned and without a Payment.refunded record**. The status map contradicts the scope and the refund FR. Trust-destroying inconsistency.
- **Fix:** In v1, remove `returned`/`cancelled→refunded` from the reachable map (returns are v2), or require that any transition into a `refunded`/`cancelled` order status be driven only by an actual refund/cancel action that moves money. Order status must never assert "refunded" without a refunded Payment.

### H-6. Digital refund-and-keep: buyer keeps the good and the money
- **Where:** FR-13 (re-openable grant forever), FR-17, §6.2 + NOTE-FOR-PM, Q6.
- **Scenario:** Buyer pays Stars, downloads the asset, requests refund, owner refunds (Stars returned), buyer **keeps the file and the money** because revoke-on-refund is deferred (FR-13 grant is permanently re-openable). For a real-money tool explicitly aimed at "sellers of valuable digital assets," this is a standing fraud vector, not a theoretical edge. The PRD flags it as "emotionally load-bearing" but parks it.
- **Fix:** Ship the *minimal* revoke in v1 even without the full entitlement system: on refund, flip the access grant to `revoked` and deny re-open. This is a one-field change (grant status check in FR-13), independent of the deferred max-downloads/expiry machinery. Treat as a launch requirement for any non-trivial digital catalog.

---

## MEDIUM

### M-1. Reservation-exhaustion griefing (inventory denial)
- **Where:** FR-9 (reservation at checkout, 15-min TTL), NFR-8 (rate limits checkout but no reservation cap).
- **Scenario:** An attacker repeatedly starts checkout for the last units (cheap Telegram accounts / repeated sessions), holding all stock in 15-min reservations and never paying, blocking real sales indefinitely by re-holding on expiry. NFR-8 rate-limits *checkout* but sets no **per-buyer active-reservation cap** or global reservation ceiling.
- **Fix:** Cap concurrent active reservations per buyer and per variant; require payment-session start within a tight window; consider shorter holds with extension on PSP redirect.

### M-2. Partial refunds unmodeled
- **Where:** FR-17 ("Order flips to `refunded`," whole-order), addendum §D.
- **Scenario:** FR-17 models refund as an all-or-nothing Order flip. Real disputes are often partial (one line of a multi-item physical order, or a goodwill partial). Stars `refundStarPayment` is whole-charge (so partial Stars genuinely can't be done and that constraint should be stated), but Stripe supports partial refunds and owners will expect them. No partial-refund state, and no statement that Stars partials are impossible.
- **Fix:** Either explicitly scope v1 to full-Order refunds (and document that Stars is whole-charge only), or model partial refunds with a refunded-amount field and a `partially_refunded` state.

### M-3. `failed` delivery has no specified recovery transition
- **Where:** FR-15 ("illegal transitions rejected"), addendum §E (`failed → processing`).
- **Scenario:** `failed` maps back to Order `processing`, but the legal *recovery* transitions from `failed` aren't enumerated. Can the owner re-dispatch (`failed → dispatched`)? Refund? It's an in-scope side-exit with an undefined next step, and "illegal transitions rejected" will block recovery if the legal set isn't defined.
- **Fix:** Enumerate the full legal transition set including recovery from `failed` (e.g., `failed → dispatched` retry, `failed → refunded` via FR-17).

### M-4. Orphan `pending_payment` orders / undefined `cancelled` entry
- **Where:** Order Status enum includes `cancelled`; no FR transitions an order to `cancelled`; FR-9 sweep releases stock but not the order.
- **Scenario:** Buyer abandons checkout; the reservation sweep releases inventory but the Order sits in `pending_payment` forever. `cancelled` is in the enum but customer-cancel is deferred and there's no owner-cancel FR — so nothing legitimately produces `cancelled`. Dangling orders pollute the queue and analytics.
- **Fix:** Add a requirement: on reservation expiry / PSP session expiry, transition the unpaid Order to `cancelled` (and handle Stripe `checkout.session.expired`).

### M-5. FR-10 consequence text doesn't include the `refunded` state in the early-exit
- **Where:** FR-10 ("duplicate webhook for an already-`succeeded` Payment is a no-op"); addendum §D says "succeeded/refunded."
- **Scenario:** A late duplicate `successful_payment` arriving **after** a refund must also be a no-op. The addendum's guard checks `succeeded || refunded`, but the FR-10 testable consequence only names `succeeded`. If implemented to the FR letter, a post-refund duplicate could re-fulfill.
- **Fix:** Make FR-10 say "already in any terminal Payment state (`succeeded` or `refunded`)."

### M-6. Signed-token signing key is undefined; nonce single-use not specified
- **Where:** FR-8 (signed token `{order id, nonce}`), addendum §D; env list has no token-signing secret.
- **Scenario:** The invoice payload token is "verified server-side," but **which secret signs it** is unspecified (no `TOKEN_SIGNING_SECRET` in the env contract), and the nonce's single-use / binding semantics aren't stated. If the token isn't bound to a single order+amount and the nonce isn't consumed, it's at best redundant, at worst spoofable/replayable.
- **Fix:** Define the signing key in the config contract, bind the token to order id + amount + a single-use nonce, and state server-side nonce consumption.

### M-7. initData replay window + query_id store unspecified; 24h default is generous
- **Where:** FR-1 / NFR-3 (auth_date max-age default 24h; replay rejected "after first use").
- **Scenario:** A captured `initData` is replayable for up to 24h unless query_id reuse is tracked — but the PRD doesn't specify where/how long seen `query_id`s are stored, so the replay-protection claim has no storage/TTL contract. 24h is a long validity window for a bearer credential.
- **Fix:** Specify a seen-query_id store with TTL ≥ the max-age window, and consider lowering the default max-age (e.g., 1h) with the 24h as configurable ceiling.

### M-8. Digital limited-stock (license keys) reservation coverage unclear
- **Where:** FR-9 framed around UJ-3 (physical); FR-13 digital grant.
- **Scenario:** Digital goods with finite inventory (license keys, limited drops) need the same reservation/commit guarantees, but FR-9's language and examples are physical-only. The Stars flow's relationship to reservations isn't stated.
- **Fix:** State that reservations/commit apply to any variant with finite inventory regardless of type, including the Stars path.

---

## LOW

### L-1. Sequential per-Shop order numbers leak volume
- **Where:** FR-11 (gapless sequential).
- Competitors/buyers can enumerate order volume from `#1042`. Also gapless-under-concurrency forces a serialized counter (contention). Consider a non-sequential public reference with an internal sequence, or accept the leak explicitly.

### L-2. Blocked-bot / permanently-failed notifications
- **Where:** FR-19 (after N attempts "marked failed and surfaced").
- If a buyer blocks the bot, ship/refund DMs fail permanently. Acceptable since tracking is in-app, but "surfaced" has no defined surface; specify where the owner sees dead notifications.

### L-3. Stars refund window
- **Where:** FR-17, addendum §C (Fragment ~21-day hold).
- Telegram may bound how late `refundStarPayment` can be issued; an old-order refund can fail. Specify owner-facing handling when the rail rejects a late refund.

---

## What the PRD already gets right (to avoid over-correcting)
- Transactional notification outbox (FR-19) and the explicit "actions aren't auto-retried" reasoning — apply the *same* reasoning to refunds (H-1) and capture-fulfillment (C-4).
- Single transactional mutation for paid-state + payment + inventory commit + outbox (FR-10) — correct for *same-charge* dedupe.
- Concurrent last-unit reservation (FR-9 / NFR-2) — correct for the concurrent case; gaps are the *temporal* cases (C-3).
- Fulfill-only-on-terminal-success and never on pre-checkout (FR-8) — good.
- Counter-metric SM-C1 (don't trade safety for setup speed) — keep it and add the webhook-auth and amount-match cases to SM-3.

## Recommended additions to the SM-3 stress suite
1. Forged webhook (bad signature/secret) ⇒ zero state change. (C-1)
2. Two distinct charges, one order ⇒ one fulfillment, second auto-refunded. (C-2)
3. Reservation expires mid-payment ⇒ no oversell; paid order honored or refunded, never lost. (C-3)
4. Fulfilling mutation forced to fail ⇒ payment lands in dead-letter + refund-eligible. (C-4)
5. Underpaid/wrong-currency capture ⇒ not fulfilled. (C-5)
6. Refund external success + post-mutation crash ⇒ retry does not double-refund. (H-1)
7. Product type/price edited mid-checkout ⇒ invariant honored against snapshot. (H-2/H-3)
8. Digital refund ⇒ access grant revoked. (H-6)
