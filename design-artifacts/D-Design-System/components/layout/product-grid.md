# ProductGrid [[product-grid]]

**Type:** Layout
**Category:** Grid
**Purpose:** Reactive 2-column grid of ProductCards.

---

## Overview

Lists active products, reflowing on data changes without refresh (Convex `useQuery`). 2-col mobile / 3+ desktop.

---

## Variants

Column count by viewport; optional seeded/first-run empty variant.

---

## States

- loading (skeleton)
- default
- empty

---

## Styling

Grid gap `space-md`; page padding `space-md`; equal-height cards.

---

## Behavior

Subscribes to active-product query; reactive add/remove/price (FR-2). No polling.

---

## Accessibility

**ARIA:** list/listitem. Cards focusable.

---

## Usage

### When to Use
Storefront listing.

### When Not to Use
Owner/order lists (use OrderListItem).

### Best Practices
- Only `isActive=true`
- Skeletons while loading
- Reactive, never polled

---

## Used In

**Pages:** 2

- 1.2 first-run-storefront
- 2.1 storefront

---

## Related Components

ProductCard, EmptyState

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-2.
