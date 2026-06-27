# 05: Owen Stocks the Shop

**Project:** Telegram Store Front
**Created:** 2026-06-26
**Method:** Whiteport Design Studio (WDS)
**Maps to:** PRD FR-18 (catalog management) — supporting owner journey

---

## Transaction (Q1)

**What this scenario covers:**
Stand up a live catalog from scratch — create products with variants, prices, and images, and activate them so buyers can purchase.

---

## Business Goal (Q2)

**Goal:** A complete, credible owner surface (so Devin can ship a working store)
**Objective:** SM-4 (adoption — the owner surface already works); NFR-5 (every price edit audited).

---

## User & Situation (Q3)

**Persona:** Owen the Operator (SERVED-THROUGH — Owner)
**Situation:** Owen (or Devin's client) is setting up the shop for the first time, replacing the seeded Hello-Store items with the real catalog.

---

## Driving Forces (Q4)

**Hope:** Add products quickly and see them go live in the storefront. *(O+1)*
**Worry:** Fiddly editing, or unsure whether a product is actually active and correctly priced. *(O−3)*

---

## Device & Starting Point (Q5 + Q6)

**Device:** Mobile/Desktop (Telegram Mini App, gated owner surface)
**Entry:** From the authenticated Owner Dashboard (reuses 4.1 auth + 4.2 home), opens catalog management.

---

## Best Outcome (Q7)

**User Success:**
Owen creates a product with variants (size, price delta, inventory), uploads images, sets it active, and immediately sees it appear in the reactive storefront — with the price edit captured in the audit log.

**Business Success:**
A functioning catalog-management surface that makes the skeleton shippable as a real foundation (SM-4), not a demo — completing the owner half of what Devin evaluates.

---

## Shortest Path (Q8)

1. **Catalog Management** — lists existing products with active/inactive state; taps "New product."
2. **Product Editor** — enters name, description, price, currency; adds variants with inventory + price delta; uploads images; sets active. Saves → product appears live in the storefront; the edit is audited. ✓

---

## Trigger Map Connections

**Persona:** Owen the Operator (SERVED-THROUGH)

**Driving Forces Addressed:**
- ✅ **Want:** O+1 operate the shop easily
- ❌ **Fear:** O−3 untrustworthy / unclear product state

**Business Goal:** SM-4 adoption (owner surface works) + NFR-5 auditability — Objective 4.

---

## Scenario Steps

| Step | Folder | Purpose | Exit Action |
|------|--------|---------|-------------|
| 5.1 | `5.1-catalog-management/` | Product list with active/inactive state | Taps "New product" |
| 5.2 | `5.2-product-editor/` | Create/edit: variants, price, images, activate ✓ | Saves → live in storefront |

**First step** (5.1) includes full entry context (Q3 + Q4 + Q5 + Q6).
**On-step interactions:** image upload + variant add/remove on 5.2; reactive storefront reflection noted as the save outcome.
