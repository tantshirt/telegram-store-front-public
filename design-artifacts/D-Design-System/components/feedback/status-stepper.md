# StatusStepper [[status-stepper]]

**Type:** Feedback
**Category:** Progress
**Purpose:** Order/shipment status stepper, derived and reactive.

---

## Overview

Paid → Preparing → Dispatched → Delivered, derived from Shipment Status (FR-16); reactive, no refresh (FR-14, NFR-6).

---

## Variants

horizontal (compact) · vertical (with timeline).

---

## States

- default
- in-progress
- complete
- exception (returned/failed)

---

## Styling

Dots `stepper-dot-size`; complete=`success`, current=`accent`, pending=`hint`, exception=`error`.

---

## Behavior

Subscribes to order/shipment state; animates advance (motion-base).

---

## Accessibility

**ARIA:** progressbar; current step announced; reduced-motion.

---

## Usage

### When to Use
Buyer order tracking.

### When Not to Use
Arbitrary multi-step forms.

### Best Practices
- Derive, never hand-set
- Reactive, no polling

---

## Used In

**Pages:** 1

- 3.3 order-tracking

---

## Related Components

EventTimeline, OrderListItem

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-14/16.
