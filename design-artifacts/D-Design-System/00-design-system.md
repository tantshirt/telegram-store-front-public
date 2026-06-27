# Design System: Telegram Store Front

> Components, tokens, and patterns that grow from actual usage — not upfront planning.

**Created:** 2026-06-26
**Phase:** 7 — Design System (optional)
**Agent:** Freya (Designer)

---

## What Belongs Here

The Design System captures reusable patterns that emerge during UX Design (Phase 4). It is not designed upfront — it crystallizes from real page specifications.

**What goes here:**
- **Design Tokens** — Colors, spacing, typography, shadows
- **Components** — Buttons, inputs, cards, navigation elements
- **Patterns** — Layouts, form structures, content blocks
- **Visual Design** — Mood boards, design concepts, color and typography explorations
- **Assets** — Logos, icons, images, graphics

**What does NOT go here:**
- Page-specific content (that lives in `C-UX-Scenarios/`)
- Business logic or API specs (that's BMM territory)
- Aspirational components nobody uses yet

**When to skip this phase:**
- Using shadcn/ui or Material UI → the library IS your design system
- Simple sites with Tailwind → tokens in `tailwind.config` are enough

**Learn more:**
- WDS Course Module 12: Functional Components — Patterns Emerge
- WDS Course Module 13: Design System

---

## Folder Structure

```
D-Design-System/
├── 00-design-system.md          ← This file (hub + guide)
├── 01-Visual-Design/            [Early design exploration]
│   ├── mood-boards/             [Visual inspiration, style exploration]
│   ├── design-concepts/         [NanoBanana outputs, design explorations]
│   ├── color-exploration/       [Color palette experiments]
│   └── typography-tests/        [Font pairing and hierarchy tests]
├── 02-Assets/                   [Final production assets]
│   ├── logos/                   [Brand logos and variations]
│   ├── icons/                   [Icon sets]
│   ├── images/                  [Photography, illustrations]
│   └── graphics/                [Custom graphics and elements]
└── components/                  [Emerges during Phase 4]
    ├── interactive/             [Buttons, toggles, tabs]
    ├── form/                    [Inputs, selects, checkboxes]
    ├── layout/                  [Containers, grids, sections]
    ├── content/                 [Cards, lists, media blocks]
    ├── feedback/                [Alerts, toasts, progress]
    └── navigation/              [Menus, breadcrumbs, links]
```

**01-Visual-Design/** is used early — before or during scenarios — for exploring visual direction. Mood boards, color palettes, typography tests, and AI-generated design concepts live here.

**02-Assets/** holds final, production-ready assets. Logos, icons, images, and graphics that are referenced from page specifications.

**components/** grows organically during Phase 4 as patterns emerge across page specifications.

---

## For Agents

**Workflow:** `skill:wds-7-design-system`
**Agent trigger:** `DS` (Freya)
**Router:** `./resources/wds-7-design-system/design-system-router.md`
**Templates:** `./resources/wds-7-design-system/templates/`
**Guide:** `./resources/agent-guides/freya/design-system.md`

**Before creating any component:**
1. Check if it already exists in the chosen component library
2. Look at actual usage in `C-UX-Scenarios/` page specs — extract, don't invent
3. Load the component template from the workflow templates folder

**File naming:** Number all documents with a two-digit prefix: `01-design-tokens.md`, `02-button.md`, etc. Update the sections below as each file is created.

**Harm:** Designing an abstract component library before any pages exist. Components without real usage are decoration. They waste time and create maintenance burden for patterns nobody needs.

**Help:** Extracting patterns from real page specs. When three pages use similar card layouts, that's a component. The design system documents what emerged, making future pages faster and more consistent.

---

## Spacing Scale

> **Bring your own or use ours.** If your project already has a design system with a spacing scale (Tailwind, Material, Carbon, your own tokens), use that. Map your token names below so page specs reference them consistently. If you don't have one yet, WDS provides a default 9-token scale to get started.

### Option A: Use your existing design system

Replace the table below with your system's spacing tokens. Any naming convention works — numbered (`spacing-4`), t-shirt (`sm`/`md`/`lg`), or your own. The only rule: page specs reference token names, never raw pixel values.

### Option B: WDS default scale

Nine tokens, symmetric around `space-md` (the baseline). Freya will propose pixel values during the first design session.

`space-md` is to spacing what `text-md` is to typography — the default you reach for first. It's the gap between paragraphs, between form fields, between list items. Everything else is relative to it: `space-sm` is tighter, `space-lg` is more generous.

| Token | Value | Use |
|-------|-------|-----|
| space-3xs | 2px | Hairline gaps (icon-to-label, inline elements) |
| space-2xs | 4px | Minimal spacing (badge padding, tight lists) |
| space-xs | 8px | Tight spacing (within compact groups) |
| space-sm | 12px | Small gaps (between related elements) |
| **space-md** | 16px | **Default element spacing (the baseline)** |
| space-lg | 24px | Comfortable spacing (card padding, form fields) |
| space-xl | 32px | Section padding |
| space-2xl | 48px | Section gaps |
| space-3xl | 64px | Page-level breathing room |

> **Values seeded from Phase 4 (autonomous draft, 8px grid).** Proposed by Freya; confirm against the real Mini App build. Telegram WebView safe-area insets are applied *on top of* page padding, not instead of it.

### Optical adjustments

Sometimes the math is right but the eye says it's wrong. A circular image leaves white corners, a light element on a light background looks more spaced than it is. When this happens, use token math — not raw pixels:

```
space-lg - space-3xs    → "standard spacing, pulled in by a hairline"
space-xl + space-2xs    → "section padding, nudged out slightly"
```

In page specs, always annotate why:

| Padding top | **space-lg - space-3xs** (optical: circular image adds perceived whitespace) |

**Rules:**
- Adjustments always use token math: `base ± correction`
- Always annotate the reason — future readers need to know this wasn't a mistake
- If adjusting by more than one step, the base token is probably wrong — reconsider

In CSS: `calc(var(--space-lg) - var(--space-3xs))`

<!--
  space-md is typically 16px (on an 8px grid) or 12px (on a 4px grid) — the most common
  default spacing on the web. Same ballpark as body text size, which is not a coincidence.

  The pixel values are yours to define. Common starting points:
  2/4/8/12/16/24/32/48/64 (8px grid) or 4/6/12/16/24/32/48/72.
  You can adjust later — specs stay valid because they reference names, not numbers.
-->

---

## Type Scale

> **Bring your own or use ours.** Same principle as spacing — if your project has a type system, map it here. If not, use the WDS default.

The type scale controls **visual size** — how big text looks. This is separate from semantic level (H1, H2, p) which controls **document structure**. An H2 in a sidebar might be `text-sm`. A tagline might be a `<p>` at `text-2xl`. The semantic level is for accessibility and SEO; the type token is for visual hierarchy.

Headings can have different typefaces, weights, and styles on different pages. A landing page H1 might be a serif display font at `text-3xl` italic. An admin page H1 might be clean sans-serif at `text-lg` medium. Each page spec declares its own typographic treatment — the type scale provides the shared sizing vocabulary.

### Option A: Use your existing type system

Replace the table below with your system's type tokens.

### Option B: WDS default scale

Nine tokens, symmetric around `text-md` (body text). Freya will propose sizes during the first design session.

| Token | Value | Use |
|-------|-------|-----|
| text-3xs | 10px | Fine print, legal text |
| text-2xs | 11px | Metadata, timestamps |
| text-xs | 12px | Captions, helper text |
| text-sm | 14px | Labels, secondary text |
| text-md | 16px | Body text (the baseline) |
| text-lg | 18px | Emphasis, lead paragraphs |
| text-xl | 22px | Subheadings |
| text-2xl | 28px | Section titles, display text |
| text-3xl | 34px | Hero headings, page titles |

> **Values seeded from Phase 4 (autonomous draft).** Confirm against Telegram theme params (the Mini App inherits the client's light/dark theme — colors should map to Telegram `themeParams`, defined in the Tokens section once visual design starts).

<!--
  text-md (body text) is typically 16px or 14px — the most common baseline on the web.
  Common starting points: 11/12/13/14/16/18/20/24/32 or 10/11/12/14/16/18/22/30/40.
  Line heights should align to your spacing grid for vertical rhythm.
-->

---

## Tokens

_Additional design tokens (colors, shadows, borders) will be documented here as they emerge from page specifications._

---

## Patterns

<!--
  Patterns are organized BY the spacing, not by object pairs.
  Each spacing value/composition accumulates a list of where it's used.

  When the designer says "more space here", the agent fixes it, reflects
  what it learned, and adds the situation to the relevant pattern below.

  The agent does NOT ask "why?" — it observes and reflects:
  "Got it — large image above a card row needs extra room. I'll remember that."

  EXTRACTION RULES — objects vs spacing:
  - Objects: first use stays in the page spec. Second use → extract here.
  - Spacing: first use → immediately extract here. No waiting.
  Spacing is relational — a decision about two object types is universal from day one.

  CONTEXT RULE: Entries are context-free by default (universal).
  Add context only when the same object pair needs DIFFERENT spacing
  in different situations. When that happens, BOTH entries get context
  so you can tell them apart. Before the first violation, keep it clean.
-->

Spacing objects are first-class — they have IDs in page specs (e.g., `hem-v-space-xl`) and live here organized by value. Each spacing value accumulates the situations where it's used. The list grows from real design decisions.

_Patterns will be documented here as spacing objects recur across pages._

<!--
  Example format (delete when real patterns emerge):

  ### space-sm
  | Above | Below | Why |
  |-------|-------|-----|
  | Heading | Subheading | Tight pair — always read together |
  | Icon | Label (inside button) | Compact inline group |

  ### space-lg
  | Above | Below | Why |
  |-------|-------|-----|
  | Card | Card (grid gap) | Comfortable breathing room |
  | Image | Caption | Standard image-to-text |

  ### space-zero
  | Above | Below | Why |
  |-------|-------|-----|
  | Header | Service menu | One continuous nav unit |
  | Icon bar | Section below | Flush — belongs to the section above |

  ### v-separator-2xl
  | Above | Below | Why |
  |-------|-------|-----|
  | About preview | Trust cards | Gray line, equal space above/below |
-->

---

## Components

> **Seeded from Phase 4 page specs (autonomous draft).** These are the recurring custom components referenced across the 21 page specifications. Phase 5 (Design System) formalizes each with full anatomy, states, and props. A component earns its place here once used on ≥2 pages (per WDS extraction rule); first-use-only items stay in their page spec until reused.

| Component | Category | Used on | Purpose |
|-----------|----------|---------|---------|
| **AppShell** | layout | all | Safe-area-aware Mini App frame; applies Telegram theme params + insets (NFR-6) |
| **MainButtonProxy** | interactive | 1.3, 2.2, 2.3, 3.1 | Maps a page CTA to the native Telegram MainButton |
| **ProductGrid** | layout | 1.2, 2.1 | Reactive 2-col grid of ProductCards |
| **ProductCard** | content | 1.2, 2.1 | Image · name · PriceTag; opens product detail |
| **SearchBar** | form | 2.1 | Case-insensitive substring search (FR-4) |
| **ImageCarousel** | content | 2.2 | Product image gallery |
| **VariantSelector** | interactive | 2.2 | Variant chips with live availability (FR-3) |
| **PriceTag** | content | 2.1, 2.2, 4.2 | Currency-aware price; net-of-fee variant for owner (FR-17) |
| **OrderSummary** | content | 1.4, 2.4 | Receipt: line items, total, order number |
| **OrderListItem** | content | 2.6, 4.2, 4.3, 5.1 | Order/row with status + action (queue & list variants) |
| **StatusStepper** | feedback | 3.3 | Derived order-status stepper, reactive (FR-16) |
| **EventTimeline** | feedback | 3.3, (4.x) | Reverse-chronological event log |
| **AddressForm** | form | 3.2 | Shipping address, Provider-Pack validated |
| **FormField** | form | 4.1, 5.2 | Labeled input + inline validation/error |
| **Toggle** | interactive | 5.1, 5.2 | Active/inactive state |
| **ImageUploader** | form | 5.2 | R2 presigned upload + client downscale |
| **AuditLogList** | content | 4.6 | actor·action·entity·timestamp rows (NFR-5) |
| **EmptyState** | feedback | 2.1, 2.6, 4.3, 5.1 | Friendly empty/zero-data messaging |
| **Toast / Alert** | feedback | many | Success/error microcopy (tone: trustworthy, clear) |

**Notes:**
- The native **Telegram MainButton**, **invoice sheet** (Stars), and **PSP-hosted Checkout** (Stripe) are *platform-rendered* — the skeleton owns invocation + webhook handling, not their UI. Don't rebuild them as components.
- Color/theme tokens are intentionally deferred to the visual-design step — the Mini App should inherit Telegram `themeParams` (light/dark) rather than hard-code a palette.

---

_Created using Whiteport Design Studio (WDS) methodology_
