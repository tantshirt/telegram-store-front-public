# OrderListItem [[order-list-item]]

**Type:** Content
**Category:** List Item
**Purpose:** Order/product row with status + action — buyer, dashboard, queue, catalog variants.

---

## Overview

The workhorse row: identifier, derived status, context action (open grant, track, fulfill, edit). Variants reskin per surface.

---

## Variants

buyer-order · owner-order · fulfillment-queue (oldest-first) · catalog-row (with Toggle).

---

## States

- default
- selected
- disabled

---

## Styling

Padding-y `space-md`; gap `space-sm`; status pill semantic color; hairline divider.

---

## Behavior

onClick → detail; reactive status (FR-16); queue variant sorts oldest-first.

---

## Accessibility

**ARIA:** listitem, name = id + status; action labelled.

---

## Usage

### When to Use
Any list of orders/products.

### When Not to Use
A single order receipt (use OrderSummary).

### Best Practices
- Reactive, derived status
- One tap target per row

---

## Used In

**Pages:** 4

- 2.6 my-orders-and-help
- 4.2 dashboard-home
- 4.3 fulfillment-queue
- 5.1 catalog-management

---

## Related Components

StatusStepper, Toggle, PriceTag

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-15/16/18 surfaces.
