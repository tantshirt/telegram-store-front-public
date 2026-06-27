# Data Model — Convex Schema

The binding entity model for the storefront. Tables and indexes are the contract; field-level types follow the Convex `v.*` validators from the source. Money is stored in **minor units** (`*Minor`) as integers; Stars amounts are integer XTR (no decimals). Timestamps are epoch millis.

## Identity & wallet

- **users** — Telegram identity. Fields: `telegramId`, `firstName`, `lastName?`, `username?`, `languageCode?`, `createdAt`, `lastSeenAt?`. Index: `by_telegram_id`.
- **tmaAuthReplays** — replay cache for `initData`. Fields: `queryId`, `createdAt`. Index: `by_query_id`. (Insert-or-throw makes auth check-and-record atomic.)
- **userBalances** — `userId`, `availableCredits`, `updatedAt`. Index: `by_user`.
- **ledgerEntries** — double-entry credit/debit. Fields: `userId`, `type` (`credit`|`debit`), `source` (`stars_topup`|`ton_payment`|`order_spend`|…), `amount`, `balanceAfter`, `referenceId?` (payment/order id), `createdAt`. Indexes: `by_user_createdAt`, `by_reference`.

## Shop & catalog

- **shops** — `ownerUserId`, `slug`, `name`, `description?`, `currency` (e.g. `THB`), `createdAt`. Indexes: `by_slug`, `by_owner`.
- **products** — `shopId`, `title`, `description?`, `type` (`digital`|`physical`|`credit_pack`), `imageUrl?`, `r2Key?`, `priceMinor`, `starsPrice?` (XTR for digital), `isActive`, `createdAt`. Indexes: `by_shop`, `by_shop_active`. Soft-delete = toggle `isActive`.
- **productVariants** — `productId`, `sku`, `name`, `extraPriceMinor` (delta vs base), `inventory`, `createdAt`. Indexes: `by_product`, `by_sku`.
- **discountCodes** — `shopId`, `code`, `type` (`percent`|`fixed`), `value`, `maxUses?`, `usedCount`, `validFrom?`, `validTo?`, `createdAt`. Index: `by_shop_code`.

## Cart & orders

- **carts** — `userId`, `shopId`, `status` (`active`|`converted`|`abandoned`), `createdAt`, `updatedAt`. Indexes: `by_user_status`, `by_updatedAt` (drives abandoned-cart scan).
- **cartItems** — `cartId`, `productId`, `variantId?`, `quantity`, `unitPriceMinor`, `createdAt`. Index: `by_cart`. Uniqueness on `(cartId, productId, variantId)` enforced in mutation logic.
- **addresses** — `userId`, `fullName`, `line1`, `line2?`, `city`, `state?`, `postalCode`, `country`, `phone?`, `createdAt`. Index: `by_user`.
- **orders** — `shopId`, `userId`, `cartId`, `type` (`digital`|`physical`|`credit_topup`), `status` (`pending_payment`|`paid`|`processing`|`shipped`|`completed`|`cancelled`|`refunded`), `currency`, `subtotalMinor`, `discountMinor`, `shippingMinor`, `totalMinor`, `shippingAddressId?`, `createdAt`, `updatedAt`. Indexes: `by_user_createdAt`, `by_shop_createdAt`, `by_status`.
  - **Additions (lifecycle):** `orderNumber` (per-shop human sequence, e.g. `#1042`, generated via a per-shop counter doc) + index; `taxMinor`, `taxRatePct`, `taxInvoiceId?` for TH VAT receipts.
- **orderItems** — `orderId`, `productId`, `variantId?`, `quantity`, `unitPriceMinor`, `lineTotalMinor`. Index: `by_order`.

## Payments & settlement

- **payments** — `orderId`, `userId`, `rail` (`stars`|`stripe`|`ton`|`internal_credits`), `status` (`pending`|`succeeded`|`failed`|`refunded`), `amountMinor`, `currency` (`XTR` for Stars), `externalId?` (Telegram charge id / Stripe payment_intent / TON tx hash), `idempotencyKey?`, `createdAt`, `updatedAt`. Indexes: `by_order`, `by_external` (`rail`,`externalId`), `by_idempotency`. **Idempotency key is the dedupe anchor for every webhook.**
- **payouts** *(added)* — per-rail settlement reconciliation. `shopId`, `rail` (`stars`|`stripe`|`ton`), `grossMinor`, `feeMinor`, `netMinor`, `status` (`pending`|`available`|`paid`), `externalRef?`, `availableAt?` (e.g. Stars +21d), `createdAt`. Index: `by_shop_rail`.

## Inventory safety

- **inventoryReservations** *(added)* — anti-oversell hold. `variantId`, `orderId`, `quantity`, `status` (`held`|`committed`|`released`), `expiresAt` (e.g. now + 15 min), `createdAt`. Indexes: `by_variant_status`, `by_expiry`. Available-to-sell = `inventory − Σ held`; cron over `by_expiry` releases stale holds; payment **commits** (no second decrement).

## Fulfillment & delivery

- **shipments** — `orderId`, `shopId`, `deliveryMethod` (`on_demand`|`courier`|`pickup`|`in_person`|`digital`), `providerId?`, `carrierName?`, `trackingNumber?`, `trackingUrl?` (pasted or built from template), `driverName?`, `driverPhone?`, `pickupLocation?`, `pickupCode?`, `status` (`pending`|`ready_for_pickup`|`dispatched`|`in_transit`|`out_for_delivery`|`delivered`|`failed`|`cancelled`|`returned`), `estimatedDeliveryAt?`, `proofOfDeliveryUrl?` (R2 key), `noteToCustomer?`, `shippedAt?`, `deliveredAt?`, `createdAt`, `updatedAt`. Indexes: `by_order`, `by_shop_status`, `by_tracking`. Many shipments per order allowed (split shipments).
- **shipmentEvents** — append-only timeline; one row per status change/note, never mutated. `shipmentId`, `orderId`, `status`, `message?`, `location?`, `source` (`owner`|`system`|`carrier_webhook`), `createdByUserId?`, `createdAt`. Indexes: `by_shipment_createdAt`, `by_order_createdAt`. Powers the live customer tracking feed.
- **deliveryProviders** — carrier presets. `shopId?` (null = global), `name`, `type` (`on_demand`|`courier`), `country?` (`TH`/`VN`/`SG`), `trackingUrlTemplate?` (`{tracking}` substituted), `logoUrl?`, `isActive`, `createdAt`. Indexes: `by_shop`, `by_country`.
- **shippingRates** *(added)* — delivery pricing. `shopId`, `name`, `method` (mirrors `deliveryMethod`), `matchCountry?`, `matchPostalPrefixes?`, `flatFeeMinor`, `freeOverMinor?`, `isActive`, `createdAt`. Index: `by_shop`. Checkout picks the matching rate from the address; pickup = ₿0.

## Digital fulfillment

- **entitlements** *(added)* — scoped, revocable grant. `orderId`, `userId`, `productId`, `kind` (`download`|`license`|`channel_access`), `r2Key?`, `licenseKey?`, `maxDownloads?`, `downloadCount`, `status` (`active`|`revoked`), `expiresAt?`, `createdAt`. Indexes: `by_user`, `by_order`. Download httpAction verifies entitlement, increments `downloadCount`, returns a short-lived presigned R2 URL; refund sets `status: revoked`.

## Support, social & ops

- **supportThreads** *(added)* — `orderId?`, `shopId`, `userId`, `status` (`open`|`closed`), `lastMessageAt`, `createdAt`. Indexes: `by_shop_status`, `by_user`.
- **supportMessages** *(added)* — `threadId`, `senderUserId`, `fromOwner`, `body`, `createdAt`. Index: `by_thread_createdAt`.
- **reviews** — `orderId`, `productId`, `userId`, `rating` (1–5), `comment?`, `createdAt`. Indexes: `by_product`, `by_user`. Creation gated to buyers.
- **wishlists** — `userId`, `productId`, `createdAt`. Index: `by_user_product`. Feeds back-in-stock alerts.
- **referralCodes** — `shopId`, `code`, `ownerUserId`, `rewardType` (`credit`|`discount`), `rewardValue`, `createdAt`. Index: `by_shop_code`.
- **notificationsOutbox** *(added)* — reliable DM delivery. `userId`, `kind` (`order_paid`|`shipment_update`|…), `payload`, `status` (`pending`|`sent`|`failed`), `attempts`, `lastError?`, `nextAttemptAt?`, `createdAt`. Index: `by_status_nextAttempt`. Enqueued in the same transaction as the state change; cron drains with backoff.
- **auditLog** — `actorUserId?`, `shopId?`, `action`, `entity`, `entityId`, `meta?`, `createdAt`. Index: `by_shop_createdAt`. Written on every sensitive op (refunds, status changes, price edits, shipment updates).
- **scheduledJobs** — `type` (`abandoned_cart_nudge`|`stock_alert`|…), `payload`, `scheduledAt`, `createdAt`. Index: `by_type_scheduledAt`.

> Tables marked *(added)* originate from the lifecycle gap analysis and close real production gaps (oversell, delivery pricing, entitlements, support, payouts, notification reliability, human order numbers). They are part of the contract, not optional.
