# AuditLogList [[audit-log-list]]

**Type:** Content
**Category:** List
**Purpose:** Audit log of sensitive actions.

---

## Overview

Every sensitive mutation (refund, price edit, shipment update) with actor · action · entity · timestamp (FR-18, NFR-5). Read-mostly.

---

## Variants

This component has no variants.

---

## States

- default
- empty
- filtered

---

## Styling

Rows gap `space-sm`; actor `text-sm` medium; timestamp `text-2xs` mono in `hint`.

---

## Behavior

Reactive read; optional filter by entity/action.

---

## Accessibility

**ARIA:** table/list; time elements.

---

## Usage

### When to Use
Owner audit view.

### When Not to Use
Buyer event history (use EventTimeline).

### Best Practices
- Append-only
- Actor + timestamp always

---

## Used In

**Pages:** 1

- 4.6 audit-and-outbox

---

## Related Components

EventTimeline

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes NFR-5.
