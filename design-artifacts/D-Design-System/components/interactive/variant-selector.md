# VariantSelector [[variant-selector]]

**Type:** Interactive
**Category:** Selector
**Purpose:** Selectable product variants with live availability.

---

## Overview

Chips per variant. Availability = inventory − active Reservations (FR-3). Zero-availability shown unavailable, not selectable.

---

## Variants

chip row (few) vs dropdown (many).

---

## States

- default
- selected
- unavailable (per variant)
- all-unavailable

---

## Styling

Chips radius `radius-full`; selected=`accent`+`accent-text`; unavailable dimmed+strikethrough.

---

## Behavior

Selecting updates price delta + MainButton enabled state; reactive availability.

---

## Accessibility

**ARIA:** radiogroup; disabled announced; arrow nav.

---

## Usage

### When to Use
Product detail with variants.

### When Not to Use
Products without variants.

### Best Practices
- Reflect live availability
- Block add when 0

---

## Used In

**Pages:** 1

- 2.2 product-detail

---

## Related Components

PriceTag, MainButtonProxy

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-3.
