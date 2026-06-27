# DESIGN.md — the "Aurora" design system

> The visual contract. Source of truth: [`app/globals.css`](app/globals.css). This file documents the intent; the CSS variables are authoritative. [`AGENTS.md`](AGENTS.md) covers architecture, [`PRODUCT.md`](PRODUCT.md) covers behavior.

## Philosophy — the store owns its identity

The Mini App runs inside Telegram, but **a premium storefront does not inherit its skin from whatever theme the user happens to run.** So we adopt Telegram's **light/dark *signal* only** (`lib/tma.ts` reads `colorScheme` and sets `data-theme`) — never its colors. One graphite/paper canvas, one signature accent, glass only where the blur earns it.

**Light is the default** (warm editorial paper). Dark is opt-in via the Telegram signal. Outside Telegram (browser/dev) the light editorial theme is set on `<html>`.

## Re-branding — one knob

Change **`--accent`** (and its `--accent-strong` / `--accent-ink`) in `globals.css`. Every surface, button, badge, and glow derives from it. That's the whole re-brand.

## Color — semantic roles (not fixed hex in components)

Components reference semantic CSS variables, never raw hex. The two themes:

| Role | Light (default) | Dark |
|---|---|---|
| `--bg` (canvas) | `#faf8f5` warm paper | `#0c0e0d` graphite |
| `--surface` | `#ffffff` | `#181b19` |
| `--surface-2` (fills) | `#f1eee9` | `#21241f` |
| `--ink` (text) | `#080a10` near-black | `#f4f3ef` |
| `--muted` / `--faint` | `#6c6c70` / `#9a9a9e` | `#a8a9a2` / `#74766e` |
| `--accent` (brand) | `#214433` **forest green** | `#57b083` (lifted for legibility) |
| `--accent-ink` | `#ffffff` | `#06140d` |
| `--success` (in-stock/paid) | `#1f7a4d` | `#57b083` |
| `--warning` (pending/hold) | `#b4791a` | `#e0b15a` |
| `--danger` (failed/sale) | `#d13648` | `#e5616f` |

> **Green is intentional** — "go / buy / money." The in-stock/paid `--success` green is *decoupled* from the (also-green) brand `--accent`, so a paid badge never reads as a brand chip.
>
> **Legacy `--tg-*` aliases** map to the brand (`--tg-accent → --accent`, etc.) so any older component that referenced Telegram theme vars upgrades to the brand for free.

## Typography

- `--font-sans` → **Inter** (`--font-inter`), system fallback — body/UI baseline.
- `--font-display` → **Instrument Sans** (`--font-instrument`) → Inter fallback — headings/editorial.
- Type scale: `--text-3xs` 10 · `2xs` 11 · `xs` 12 · `sm` 14 · `md` 16 (body) · `lg` 18 · `xl` 22 · `2xl` 28 · `3xl` 34 · `4xl` 44.
- Weights: 400 / 500 / 600 / 700.

## Spacing — 8px grid

`--spacing-3xs` 2 · `2xs` 4 · `xs` 8 · `sm` 12 · `md` 16 (baseline) · `lg` 24 · `xl` 32 · `2xl` 48 · `3xl` 64.

> Telegram safe-area insets apply **on top of** page padding via `env(safe-area-inset-*)`. Mobile-first: touch targets ≥ 44px.

## Radius / shadow / motion

- Radius: `--radius-sm` 8 · `md` 12 (cards/inputs/buttons) · `lg` 16 (sheets) · `xl` 22 · `full` 999.
- Shadow: `--shadow-soft` (quiet editorial lift) · `--shadow-pop` (accent-tinted glow on hero CTAs).
- Auras: `--aura-1/2` are whisper-quiet background tints — editorial stays clean, not glowy.
- Motion easing: `--ease-out-quint`, `--ease-out-expo`. Keep transitions ~150–300ms.

## Working with the system

- **Add a color?** Don't. Map your need to an existing semantic role, or add a new role variable in both themes in `globals.css`.
- **Never hard-code hex** in a component — reference the variable so re-brand and dark mode keep working.
- **Status UI** (StatusStepper, toasts) uses `--success` / `--warning` / `--danger`, matching the order state machine in `PRODUCT.md`.
- The owner dashboard and buyer storefront share these tokens — one system, two surfaces.

_Components live in [`components/ui`](components/ui) (primitives) and [`components/owner`](components/owner) (dashboard)._
