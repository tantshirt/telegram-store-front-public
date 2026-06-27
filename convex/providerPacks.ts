/**
 * Provider Packs (FR-22). A Provider Pack is a defined INTERFACE — currency, delivery
 * fee, tax-line rule, courier presets, address validation. Core checkout/fulfillment
 * logic depends only on this interface, never on a specific pack, so an adopter localizes
 * the skeleton by swapping a pack with no core-code change.
 *
 * Two packs ship to prove the seam is real (FR-22):
 *   - `generic` — a minimal default (USD, flat fee, no tax)
 *   - `sea`     — a worked example (THB, local couriers, VAT line)
 *
 * SEA tax-line decision (was parked): a labeled VAT LINE ONLY — we do not capture
 * buyer tax details in v1.
 */

export type Address = Record<string, unknown>;

export interface ProviderPack {
  id: string;
  currency: string;
  /** Flat per-order delivery fee (a per-zone rule can read the address). */
  deliveryFee(address: Address): number;
  /** Optional tax line computed from the subtotal. */
  taxLine(subtotal: number): { label: string; amount: number } | null;
  /** Courier name → tracking-URL template (number appended). */
  courierPresets: Record<string, string>;
  validateAddress(address: Address): { ok: boolean; reason?: string };
}

const hasLine1 = (a: Address) => typeof a.line1 === "string" && a.line1.trim().length > 0;

const GENERIC: ProviderPack = {
  id: "generic",
  currency: "USD",
  deliveryFee: () => 3,
  taxLine: () => null,
  courierPresets: {
    dhl: "https://www.dhl.com/track?tracking-id=",
    ups: "https://www.ups.com/track?tracknum=",
    fedex: "https://www.fedex.com/fedextrack/?trknbr=",
  },
  validateAddress: (a) => ({ ok: hasLine1(a), reason: "A shipping address is required." }),
};

const SEA: ProviderPack = {
  id: "sea",
  currency: "THB",
  deliveryFee: () => 40,
  // VAT line only (decision) — 7%, rounded to 2dp; no buyer tax-id capture in v1.
  taxLine: (subtotal) => ({ label: "VAT 7%", amount: Math.round(subtotal * 0.07 * 100) / 100 }),
  courierPresets: {
    kerry: "https://th.kerryexpress.com/th/track/?track=",
    jnt: "https://www.jtexpress.co.th/index/query/gzquery.html?bills=",
    flash: "https://www.flashexpress.com/tracking/?se=",
  },
  validateAddress: (a) => ({
    ok: hasLine1(a) && typeof a.postcode === "string" && a.postcode.trim().length > 0,
    reason: "A shipping address and postcode are required.",
  }),
};

// On-chain TON rail: prices + delivery in native TON, no tax line. A flat 0.5 TON
// delivery fee keeps the demo concrete; per-zone rules can read the address later.
const TON: ProviderPack = {
  id: "ton",
  currency: "TON",
  deliveryFee: () => 0.5,
  taxLine: () => null,
  courierPresets: {
    dhl: "https://www.dhl.com/track?tracking-id=",
    ups: "https://www.ups.com/track?tracknum=",
    fedex: "https://www.fedex.com/fedextrack/?trknbr=",
  },
  validateAddress: (a) => ({ ok: hasLine1(a), reason: "A shipping address is required." }),
};

const PACKS: Record<string, ProviderPack> = { generic: GENERIC, sea: SEA, ton: TON };

export function getPack(id: string): ProviderPack {
  return PACKS[id] ?? GENERIC;
}

export const PACK_IDS = Object.keys(PACKS);
