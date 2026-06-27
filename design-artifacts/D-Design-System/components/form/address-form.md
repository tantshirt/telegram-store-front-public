# AddressForm [[address-form]]

**Type:** Form
**Category:** Composite
**Purpose:** Shipping address capture with Provider-Pack validation.

---

## Overview

Collects minimum PII for physical fulfillment (§10). Validation from the active Provider Pack (e.g. SEA).

---

## Variants

This component has no variants (fields adapt per Provider Pack).

---

## States

- empty
- valid
- invalid

---

## Styling

FormField stack; gap `field-gap`; inline errors in `error`.

---

## Behavior

Validates per Provider Pack on blur/submit; feeds delivery-fee calc.

---

## Accessibility

**ARIA:** labelled fields; errors via aria-describedby.

---

## Usage

### When to Use
Physical checkout.

### When Not to Use
Digital purchases.

### Best Practices
- Minimum PII only
- Validate per Provider Pack

---

## Used In

**Pages:** 1

- 3.2 physical-checkout

---

## Related Components

FormField

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-7 + FR-22 address validation.
