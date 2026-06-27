# SearchBar [[search-bar]]

**Type:** Form
**Category:** Input
**Purpose:** Single-field product search.

---

## Overview

Case-insensitive substring search over name/description (FR-4). Reactive; inactive products never appear.

---

## Variants

This component has no variants.

---

## States

- empty
- typing
- no-results

---

## Styling

Full-width; height 44px; radius `radius-md`; placeholder in `hint`.

---

## Behavior

Debounced query into catalog `useQuery`; updates ProductGrid live.

---

## Accessibility

**ARIA:** role=searchbox; clearable; Esc clears.

---

## Usage

### When to Use
Storefront catalog.

### When Not to Use
Owner data filtering.

### Best Practices
- Debounce
- Friendly no-results message

---

## Used In

**Pages:** 1

- 2.1 storefront

---

## Related Components

ProductGrid, EmptyState

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-4 (substring only).
