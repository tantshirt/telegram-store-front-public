# Component Library Configuration

**Library:** Telegram Store Front — Custom (Phase 5)
**Stack:** Next.js 15 (App Router) + React + Tailwind CSS · Telegram Mini App
**Last Updated:** 2026-06-27

---

## Installation

```bash
next@15 react react-dom tailwindcss
@telegram-apps/sdk            # (or @tma.js/sdk) + telegram-web-app.js
@tma-js/init-data-node        # server-side initData validation
convex                        # reactive data
```

---

## Approach

**Custom components**, Tailwind-styled, tokens from `design-tokens.md`. No third-party UI kit — the storefront should feel native inside Telegram, inheriting `themeParams`. Components are thin React wrappers over Convex `useQuery`/`useMutation` for reactivity (no polling).

---

## Native / Platform Surfaces — invoke, do NOT rebuild

| Surface | Provided by | WDS component that invokes it |
|---------|-------------|-------------------------------|
| Main CTA button | Telegram MainButton | **MainButtonProxy** |
| Stars payment sheet | Telegram native invoice (`openInvoice`) | checkout flow (2.3) |
| Card payment | Stripe hosted Checkout (redirect) | checkout flow (3.2) |
| Theme (light/dark) | Telegram `themeParams` | **AppShell** |
| Safe-area insets | WebView `env(safe-area-inset-*)` | **AppShell** |

These are platform-rendered. The skeleton owns invocation + webhook handling, never their pixels.

---

## Component Index

See `components/00-catalog.md` — 19 components across interactive / form / layout / content / feedback.

---

## Theme Configuration

```json
{
  "themeSource": "telegram.themeParams",
  "fallback": { "light": "default", "dark": "default" },
  "spacingUnit": "8px",
  "radius": "10px",
  "font": "system-ui (native)"
}
```

---

## Library Documentation
- Telegram Mini Apps: https://core.telegram.org/bots/webapps
- @telegram-apps SDK · Convex · Stripe Checkout · Cloudflare R2 (see `_bmad-output/specs/spec-telegram-storefront/stack.md`)
