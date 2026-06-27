# Toggle [[toggle]]

**Type:** Interactive
**Category:** Switch
**Purpose:** Binary on/off control (e.g. product active/inactive).

---

## Overview

Switches a boolean. Toggling product active is an audited state change (NFR-5) reflected reactively in the storefront.

---

## Variants

This component has no variants.

---

## States

- off
- on
- disabled
- pending (saving)

---

## Styling

Track radius `radius-full`; on=`accent`; 44px touch target.

---

## Behavior

onChange → mutation; optimistic with pending; audited when changing product state.

---

## Accessibility

**ARIA:** role=switch, aria-checked; Space/Enter.

---

## Usage

### When to Use
Boolean settings.

### When Not to Use
Multi-choice (use VariantSelector).

### Best Practices
- Pending while saving
- Audit state-changing toggles

---

## Used In

**Pages:** 2

- 5.1 catalog-management
- 5.2 product-editor

---

## Related Components

FormField

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Reflects reactively (FR-2), audited (NFR-5).
