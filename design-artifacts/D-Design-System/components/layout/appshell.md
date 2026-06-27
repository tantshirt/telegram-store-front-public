# AppShell [[appshell]]

**Type:** Layout
**Category:** Shell
**Purpose:** Root Mini App frame — applies Telegram theme + safe-area insets; hosts buyer storefront and gated owner surfaces.

---

## Overview

Wraps every screen. Reads Telegram `themeParams`, applies `env(safe-area-inset-*)` padding so content never sits under the Telegram header or device notch. Establishes the Convex provider and the `initData` session.

---

## Variants

Two contexts: **buyer** (public, Telegram-auth) and **owner** (gated). Same shell, different nav.

---

## States

- default (themed)
- loading (session establishing)
- auth-error (initData invalid)

---

## Styling

Background = `bg`; respects light/dark. Horizontal padding `space-md`; top/bottom add safe-area insets.

---

## Behavior

On mount: validate `initData` server-side, establish session, subscribe to theme changes and re-theme live. Never trust `initDataUnsafe`.

---

## Accessibility

**ARIA:** landmark roles. Inline auth-error announcements. Respects reduced-motion.

---

## Usage

### When to Use
Always — outermost wrapper for any Mini App route.

### When Not to Use
Never inside another AppShell; never for non-Mini-App web pages.

### Best Practices
- Theme from Telegram, not hard-coded hex
- Apply safe-area insets additively
- Specific auth-error copy

---

## Used In

**Pages:** 1

- all 21 pages

---

## Related Components

MainButtonProxy, Toast/Alert

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes NFR-6 + FR-1.
