# PriceTag [[price-tag]]

**Type:** Content
**Category:** Data Display
**Purpose:** Currency-aware price, with a net-of-fee owner variant.

---

## Overview

Buyer: gross in Provider-Pack currency. **Owner variant:** Stars NET of Telegram IAP fee + ~21-day settlement note (FR-17, §10) — never gross.

---

## Variants

buyer · owner-net · stars (XTR).

---

## States

- default
- stars (XTR)
- owner-net

---

## Styling

Price `text-md`/`text-lg` semibold; fee note `text-xs` in `hint`.

---

## Behavior

Formats by currency/Provider Pack; owner-net subtracts fee + annotates settlement.

---

## Accessibility

**Screen reader:** full amount + currency; owner variant says 'net of fee'.

---

## Usage

### When to Use
Anywhere a price shows.

### When Not to Use
Non-monetary numbers.

### Best Practices
- Owner always NET
- Currency from Provider Pack

---

## Used In

**Pages:** 3

- 2.1 storefront
- 2.2 product-detail
- 4.2 dashboard-home

---

## Related Components

ProductCard, OrderSummary

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Realizes FR-17 net-of-fee guardrail.
