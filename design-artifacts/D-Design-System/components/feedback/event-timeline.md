# EventTimeline [[event-timeline]]

**Type:** Feedback
**Category:** Timeline
**Purpose:** Reverse-chronological event log.

---

## Overview

Order/shipment events newest-first (each owner update appends one). Reused on owner order views.

---

## Variants

buyer (fulfillment events) · owner (all events).

---

## States

- default
- empty

---

## Styling

Vertical line; rows gap `space-sm`; timestamps `text-2xs` in `hint`.

---

## Behavior

Appends on each update; reactive.

---

## Accessibility

**ARIA:** list; time elements.

---

## Usage

### When to Use
Order tracking + owner order detail.

### When Not to Use
Audit log (use AuditLogList).

### Best Practices
- Newest first
- Human-readable timestamps

---

## Used In

**Pages:** 2

- 3.3 order-tracking
- 4.4 dispatch-and-tracking

---

## Related Components

StatusStepper, AuditLogList

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

—
