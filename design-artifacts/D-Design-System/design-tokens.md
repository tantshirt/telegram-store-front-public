# Design Tokens

**Last Updated:** 2026-06-27
**Token Count:** 9 spacing · 9 type · semantic colors (theme-mapped) · radius/shadow/motion
**Source:** Seeded from Phase 4 page specs (autonomous draft). Confirm against the real Mini App build.

---

## Colors — inherit Telegram `themeParams`

> The Mini App runs inside the Telegram client and **must adopt the user's Telegram theme** (light/dark) rather than hard-code a palette (NFR-6). Map semantic roles to Telegram WebApp `themeParams`; provide web fallbacks for browser/dev.

```yaml
# role            -> Telegram themeParams key      (fallback light / dark)
bg               -> bg_color                       (#ffffff / #17212b)
text             -> text_color                     (#000000 / #ffffff)
hint             -> hint_color                     (#707579 / #708499)
link             -> link_color                     (#3390ec / #6ab7ff)
accent           -> button_color                   (#3390ec)
accent-text      -> button_text_color              (#ffffff)
secondary-bg     -> secondary_bg_color             (#f4f4f5 / #232e3c)
header-bg        -> header_bg_color
section-bg       -> section_bg_color
destructive      -> destructive_text_color         (#df3f40)
```

### Semantic state colors (correctness UI — Toast/Alert, StatusStepper)
```yaml
success: #10b981   # paid, delivered
warning: #f59e0b   # pending, reservation hold
error:   #df3f40   # payment failed, illegal transition (map to destructive_text_color)
info:    accent    # neutral notices
```

---

## Spacing — 8px grid (symmetric around space-md)

```yaml
space-3xs: 2px
space-2xs: 4px
space-xs:  8px
space-sm:  12px
space-md:  16px   # baseline / default element spacing
space-lg:  24px
space-xl:  32px
space-2xl: 48px
space-3xl: 64px
```

> Telegram safe-area insets are applied **on top of** page padding via `env(safe-area-inset-*)`.

---

## Typography

```yaml
font-sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'  # native Telegram feel
font-mono: 'ui-monospace, "SF Mono", "JetBrains Mono", monospace'      # setup/code (1.1), order numbers

text-3xs: 10px
text-2xs: 11px
text-xs:  12px
text-sm:  14px
text-md:  16px   # body baseline
text-lg:  18px
text-xl:  22px
text-2xl: 28px
text-3xl: 34px

font-normal: 400
font-medium: 500
font-semibold: 600
font-bold: 700
```

---

## Radius / Shadow / Motion

```yaml
radius-sm: 6px
radius-md: 10px      # cards, inputs, buttons
radius-lg: 16px      # sheets, large cards
radius-full: 9999px  # chips, avatars

shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05)
shadow-md: 0 4px 12px -2px rgb(0 0 0 / 0.10)

motion-fast: 150ms
motion-base: 200ms
motion-slow: 300ms
```

---

## Component-Specific Tokens

```yaml
list-row-padding-y: space-md
list-row-gap: space-sm
card-padding: space-lg
input-height: 44px            # touch target (mobile-first)
input-padding-x: space-sm
field-gap: space-md
stepper-dot-size: 12px
```

---

_Colors are deliberately theme-mapped, not fixed — the storefront should look native inside Telegram._
