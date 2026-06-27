# Component Catalog: Telegram Store Front

> 19 custom components extracted from the 21 Phase 4 page specs. Each links to its full spec.

**Created:** 2026-06-27 · **Library:** Custom (Next.js 15 + React + Tailwind, Telegram Mini App)
**Tokens:** [design-tokens.md](../design-tokens.md) · **Config:** [component-library-config.md](../component-library-config.md)

---

## Interactive
| Component | Used on | Purpose |
|-----------|---------|---------|
| [MainButtonProxy](interactive/mainbutton-proxy.md) | 4 | Binds page CTA to native Telegram MainButton |
| [VariantSelector](interactive/variant-selector.md) | 1 | Variant chips with live availability (FR-3) |
| [Toggle](interactive/toggle.md) | 2 | Active/inactive switch (audited) |

## Form
| Component | Used on | Purpose |
|-----------|---------|---------|
| [SearchBar](form/search-bar.md) | 1 | Substring product search (FR-4) |
| [FormField](form/form-field.md) | 2 | Labeled input + inline error |
| [AddressForm](form/address-form.md) | 1 | Shipping address, Provider-Pack validated |
| [ImageUploader](form/image-uploader.md) | 1 | Product image upload to R2 |

## Layout
| Component | Used on | Purpose |
|-----------|---------|---------|
| [AppShell](layout/appshell.md) | all | Mini App frame: theme + safe-area + auth |
| [ProductGrid](layout/product-grid.md) | 2 | Reactive product grid |

## Content
| Component | Used on | Purpose |
|-----------|---------|---------|
| [ProductCard](content/product-card.md) | 2 | Product tile |
| [ImageCarousel](content/image-carousel.md) | 1 | Product image gallery |
| [PriceTag](content/price-tag.md) | 3 | Currency-aware price (+ owner net-of-fee, FR-17) |
| [OrderSummary](content/order-summary.md) | 2 | Receipt card with order number |
| [OrderListItem](content/order-list-item.md) | 4 | Order/product row (buyer/owner/queue/catalog) |
| [AuditLogList](content/audit-log-list.md) | 1 | Audit trail (NFR-5) |

## Feedback
| Component | Used on | Purpose |
|-----------|---------|---------|
| [StatusStepper](feedback/status-stepper.md) | 1 | Derived order-status stepper (FR-14/16) |
| [EventTimeline](feedback/event-timeline.md) | 2 | Reverse-chron event log |
| [EmptyState](feedback/empty-state.md) | 4 | Zero-data messaging |
| [Toast/Alert](feedback/toast-alert.md) | many | Transactional feedback (tone-driven) |

---

## Platform surfaces (NOT components — invoke, don't rebuild)
Telegram **MainButton** · Telegram **Stars invoice** (`openInvoice`) · **Stripe hosted Checkout** · Telegram **themeParams** · WebView **safe-area insets**.

---

## Most-reused (priority to build/harden first)
1. **AppShell** (all pages) — foundational
2. **OrderListItem** (4) · **EmptyState** (4)
3. **PriceTag** (3)
4. **MainButtonProxy / ProductGrid / ProductCard / OrderSummary / EventTimeline** (2 each)

_Generated with Whiteport Design Studio framework — Phase 5 (autonomous)_
