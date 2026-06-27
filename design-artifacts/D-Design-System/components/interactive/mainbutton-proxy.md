# MainButtonProxy [[mainbutton-proxy]]

**Type:** Interactive
**Category:** CTA
**Purpose:** Binds a page's primary action to the native Telegram MainButton.

---

## Overview

Headless: configures the Telegram MainButton (label, native color, progress) and wires its tap to the page's primary action — keeps the CTA native (NFR-6).

---

## Variants

By label/action only — 'Pay with Stars', 'Checkout', 'Save update'. No visual variants (platform-rendered).

---

## States

- default (active)
- progress (async)
- disabled
- hidden

---

## Styling

**Do not restyle** — color/typography from the Telegram client. Only label + enabled/progress controlled.

---

## Behavior

Sets MainButton text + onClick; `showProgress()` during checkout/refund mutations; hides when no primary action.

---

## Accessibility

Native a11y via Telegram. Use descriptive labels.

---

## Usage

### When to Use
The single most important action on a screen.

### When Not to Use
Secondary/tertiary actions; never two MainButtons at once.

### Best Practices
- One per screen
- Show progress during money mutations
- Descriptive labels

---

## Used In

**Pages:** 4

- 1.3 first-stars-payment
- 2.2 product-detail
- 2.3 stars-checkout
- 3.1 cart

---

## Related Components

AppShell

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Maps to Telegram MainButton.
