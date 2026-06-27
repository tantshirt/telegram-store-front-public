# Delivery & Tracking

SEA-aware fulfillment: once a physical order is paid, the buyer needs to see where it is and the owner needs a fast way to dispatch and push updates — without being forced to integrate any carrier API.

## Delivery taxonomy (SEA)

| Method | Examples (TH / VN) | Tracking model | Customer sees | Proof of delivery |
|---|---|---|---|---|
| **On-demand** | GrabExpress, Lalamove, Lineman / Ahamove | Paste share link (real-time in provider app) | "Track delivery" → provider link, driver + ETA | Photo (provider-supplied) |
| **Courier** | Flash, J&T, Kerry, Ninja Van, Thailand Post / GHN, GHTK, Viettel Post | Carrier preset + tracking number → templated URL | "Track parcel" → carrier page, status feed | Carrier status = delivered |
| **Self-pickup** | — | No carrier | Pickup address + collection code + ready status | Owner marks collected |
| **In-person** | Own rider / hand delivery | Manual status only | Status feed + ETA | Owner marks delivered (optional photo) |
| **Digital** | — | No shipment row | Entitlement / in-app download | Download grant |

## Two ways to attach tracking (cheapest-first)

1. **Paste a link (zero integration).** Owner copies the provider's tracking/share URL into the order → stored in `shipments.trackingUrl` → shown as a "Track delivery" button. Covers every provider, including those without a template.
2. **Pick a carrier + enter a number (templated).** Owner selects a `deliveryProviders` preset and types the tracking number; the storefront builds the URL by substituting `{tracking}` into `trackingUrlTemplate`. Nicer for high-volume couriers; can show a carrier logo.

Both coexist. **If `trackingUrl` is present it wins**; otherwise build from provider template + `trackingNumber` (`buildTrackingUrl`).

## Customer tracking screen

One reactive query (`getOrderTracking`) joins the order, its shipment(s), and the `shipmentEvents` timeline (with an ownership guard — only the order's user may read it). Because it's a Convex `useQuery`, it updates live the moment the owner posts an event — no polling. Renders:
- a **status stepper** (Paid → Preparing → Dispatched → Out for delivery → Delivered) from the latest shipment status;
- the **"Track delivery" button** → `WebApp.openLink(trackingUrl)` (leaves the WebView cleanly);
- **driver/courier details** when present (name, masked phone, carrier);
- **estimated delivery**, and once delivered the **proof-of-delivery photo**;
- a reverse-chronological **event feed** with timestamps and owner notes.

For pickup orders, swap the track button for the pickup address + collection code.

## Owner dispatch workflow

The dashboard exposes a **fulfillment queue**: paid physical orders not yet delivered, oldest-first. In one action the owner chooses a delivery method (+ provider/carrier), pastes a link or enters a number, optionally adds driver details + ETA + note, and sets shipment status. Each save (`updateShipment` mutation):
1. upserts the `shipments` row (building `trackingUrl` if templated);
2. appends a `shipmentEvents` row (`source: owner`);
3. derives + patches `orders.status` if warranted;
4. enqueues a customer notification via `notificationsOutbox` (reliable, not fire-and-forget);
5. writes `auditLog`.

Later updates ("out for delivery", "delivered" + proof photo) are one-tap status bumps that each append an event and notify. Illegal transitions are rejected by `assertValidShipmentTransition`.

## Order ↔ shipment status mapping

Keep `orders.status` coarse (drives the buyer's top-level stepper + analytics); let `shipments.status` + `shipmentEvents` carry detail. The owner sets **only** shipment status; order status is **derived and aggregated across all shipments**:

| Shipment status | Derived order status | Notes |
|---|---|---|
| `pending` / `ready_for_pickup` | `processing` | Paid, being prepared |
| `dispatched` / `in_transit` / `out_for_delivery` | `shipped` | **Any** shipment dispatched ⇒ order `shipped` |
| `delivered` (**all** shipments) | `completed` | **All** delivered ⇒ complete |
| `failed` | `processing` | Stays in-progress for retry |
| `returned` | `refunded` | After RMA + refund |
| `cancelled` | `cancelled` / `refunded` | Pre- vs post-payment dependent |

Shipment machine: `pending → dispatched → in_transit → out_for_delivery → delivered`, with `failed` / `returned` / `cancelled` as side exits.

## Delivery pricing

`shippingRates` (per shop) price delivery **before** payment: checkout picks the rate matching the address (`matchCountry` / `matchPostalPrefixes`), applies `flatFeeMinor`, waives it above `freeOverMinor`, and folds the result into `orders.shippingMinor`. Pickup rates are ₿0. The chosen rate also informs the delivery-method options on the tracking side.
