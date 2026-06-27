# OrderSummary [[order-summary]]

**Type:** Content
**Category:** Card
**Purpose:** Receipt card: line items, total, order number.

---

## Overview

Confirms a paid order with a gapless per-Shop order number (FR-11) + line items + total. Buyer confirmation + proof page.

---

## Variants

This component has no variants.

---

## States

- paid (default)
- dm-pending
- refunded

---

## Styling

Padding `space-lg`; order number `text-lg` semibold mono; success check in `success`.

---

## Behavior

Reads order snapshot (not live catalog); reflects refunded state.

---

## Accessibility

**ARIA:** region 'Order #'; status announced.

---

## Usage

### When to Use
Order confirmation / proof.

### When Not to Use
Lists of orders (use OrderListItem).

### Best Practices
- Order number prominent
- Reflect refunded honestly

---

## Used In

**Pages:** 2

- 1.4 payment-confirmed-proof
- 2.4 order-confirmation

---

## Related Components

OrderListItem, PriceTag

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-11/12.
