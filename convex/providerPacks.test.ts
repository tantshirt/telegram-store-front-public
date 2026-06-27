/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { internal } from "./_generated/api";
import { getPack, PACK_IDS } from "./providerPacks";

vi.mock("./stripe", () => ({
  refundPaymentIntent: vi.fn(async () => ({ id: "re" })),
  createCheckoutSession: vi.fn(async () => ({ id: "cs", url: "https://stripe/mock" })),
  verifyWebhookSignature: vi.fn(async () => true),
}));

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

describe("FR-22 — Provider Pack interface (two packs)", () => {
  test("both packs are registered", () => {
    expect(PACK_IDS).toEqual(expect.arrayContaining(["generic", "sea"]));
  });

  test("generic: flat delivery, no tax, FedEx preset", () => {
    const p = getPack("generic");
    expect(p.currency).toBe("USD");
    expect(p.deliveryFee({ line1: "x" })).toBe(3);
    expect(p.taxLine(100)).toBeNull();
    expect(p.courierPresets.fedex).toContain("fedex.com");
  });

  test("sea: THB, VAT 7% line only, local couriers, stricter address", () => {
    const p = getPack("sea");
    expect(p.currency).toBe("THB");
    expect(p.taxLine(100)).toEqual({ label: "VAT 7%", amount: 7 });
    expect(p.courierPresets.flash).toContain("flashexpress");
    expect(p.validateAddress({ line1: "x" }).ok).toBe(false); // needs postcode
    expect(p.validateAddress({ line1: "x", postcode: "10110" }).ok).toBe(true);
  });

  test("unknown pack falls back to generic", () => {
    expect(getPack("nope").id).toBe("generic");
  });
});

describe("FR-7/FR-22 — checkout applies the active pack's fee + tax", () => {
  test("SEA shop order total = subtotal + delivery + VAT", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await t.run(async (ctx) => {
      const shopId = await ctx.db.insert("shops", { name: "S", currency: "THB", providerPack: "sea" });
      await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });
      const productId = await ctx.db.insert("products", {
        shopId, name: "Pin", description: "d", type: "physical", price: 100, currency: "THB", galleryImages: [], isActive: true,
      });
      const variantId = await ctx.db.insert("variants", { productId, name: "Standard", priceDelta: 0, inventory: 10 });
      return { productId, variantId };
    });

    const o = await t.mutation(internal.physical.createPhysicalOrder, {
      telegramId: "42",
      items: [{ productId, variantId, quantity: 2 }],
      address: { line1: "1 Sukhumvit", postcode: "10110" },
    });

    // subtotal 200 + delivery 40 + VAT 7% of 200 (14) = 254
    expect(o.total).toBe(254);
  });
});
