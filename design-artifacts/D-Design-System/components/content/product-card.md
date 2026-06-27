# ProductCard [[product-card]]

**Type:** Content
**Category:** Card
**Purpose:** Compact product tile: image, name, price.

---

## Overview

Unit of ProductGrid. Tap opens product detail (2.2). Price via PriceTag in Shop currency.

---

## Variants

Default; optional 'unavailable' dimmed when all variants OOS.

---

## States

- default
- unavailable
- loading

---

## Styling

Padding `space-sm`; radius `radius-md`; name `text-md` medium; price `text-md` semibold.

---

## Behavior

onClick → product detail; availability badge if relevant.

---

## Accessibility

**ARIA:** link/button, name = product + price.

---

## Usage

### When to Use
Inside ProductGrid.

### When Not to Use
Standalone CTA / non-product entities.

### Best Practices
- Image, name, price only
- Tap target ≥44px

---

## Used In

**Pages:** 2

- 1.2 first-run-storefront
- 2.1 storefront

---

## Related Components

ProductGrid, PriceTag

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

—
