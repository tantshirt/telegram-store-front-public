# FormField [[form-field]]

**Type:** Form
**Category:** Input
**Purpose:** Labeled input with inline validation/error.

---

## Overview

Atomic control: label, input, helper/error. Owner auth, product editing, address fields.

---

## Variants

text · number · password · TOTP (6-digit) · textarea · select.

---

## States

- default
- focused
- filled
- error
- disabled

---

## Styling

Height 44px; padding-x `space-sm`; radius `radius-md`; label `text-sm`; error `text-xs` in `error`.

---

## Behavior

Controlled; validates on blur/submit; announces errors.

---

## Accessibility

**ARIA:** label-for; aria-invalid + aria-describedby on error.

---

## Usage

### When to Use
Any form input.

### When Not to Use
Toggles (use Toggle).

### Best Practices
- Always label
- Specific error copy

---

## Used In

**Pages:** 2

- 4.1 owner-auth
- 5.2 product-editor

---

## Related Components

AddressForm, Toggle

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

—
