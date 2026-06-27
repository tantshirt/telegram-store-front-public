/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

const MEMO = "11111111-1111-4111-8111-111111111111";
const TEN_TON = "10000000000"; // 10 TON in nanotons (product 9.5 + 0.5 delivery)

/** A TON shop (ton pack, wallet set) + a physical product priced so the order total = 10 TON. */
async function setupShop(t: ReturnType<typeof convexTest>, inventory = 5) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", {
      name: "S",
      currency: "TON",
      providerPack: "ton",
      tonWallet: "EQshop",
    });
    await ctx.db.insert("counters", { shopId, name: "order_number", value: 1000 });
    const productId = await ctx.db.insert("products", {
      shopId, name: "Tee", description: "d", type: "physical", price: 9.5, currency: "TON",
      galleryImages: [], isActive: true,
    });
    const variantId = await ctx.db.insert("variants", { productId, name: "Standard", priceDelta: 0, inventory });
    return { shopId, productId, variantId };
  });
}

async function createOrder(
  t: ReturnType<typeof convexTest>,
  productId: Id<"products">,
  variantId: Id<"variants">,
  expiresInMs = 15 * 60 * 1000,
) {
  const o = await t.mutation(internal.physical.createPhysicalOrder, {
    telegramId: "42",
    items: [{ productId, variantId, quantity: 1 }],
    address: { line1: "1 Main St" },
    paymentMemo: MEMO,
    paymentExpiresAt: Date.now() + expiresInMs,
  });
  return o;
}

const pay = (over: Partial<{ txHash: string; lt: string; fromAddress: string; amountNano: string; comment: string }>) => ({
  txHash: "h1", lt: "100", fromAddress: "EQbuyer", amountNano: TEN_TON, comment: MEMO,
  ...over,
});

describe("TON — exact payment fulfills exactly-once (ungameable)", () => {
  test("first watcher run processes fresh inbound payments instead of skipping them", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t, 5);
    const o = await createOrder(t, productId, variantId);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        result: [
          {
            transaction_id: { lt: "100", hash: "h-watch" },
            in_msg: { source: "EQbuyer", value: TEN_TON, message: MEMO },
          },
        ],
      }),
    } as Response);

    const res = await t.action(internal.ton.watch, {});
    expect(res).toEqual({ processed: 1 });
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("paid");
    fetchMock.mockRestore();
  });

  test("exact amount + memo → paid, gapless #1001, inventory decremented, shipment, payer recorded", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t, 5);
    const o = await createOrder(t, productId, variantId);
    expect(o.tonAmountNano).toBe(TEN_TON);

    const res = await t.mutation(internal.ton.recordTonPayment, pay({}));
    expect(res.status).toBe("paid");

    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("paid");
    expect(ord?.orderNumber).toBe(1001);
    expect(ord?.payerTonAddress).toBe("EQbuyer");
    const variant = await t.run((ctx) => ctx.db.get(variantId));
    expect(variant?.inventory).toBe(4);
    const shipments = await t.run((ctx) => ctx.db.query("shipments").collect());
    expect(shipments).toHaveLength(1);
  });

  test("replay: same tx hash twice → second is a no-op, inventory not double-decremented", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t, 5);
    await createOrder(t, productId, variantId);

    await t.mutation(internal.ton.recordTonPayment, pay({}));
    const second = await t.mutation(internal.ton.recordTonPayment, pay({})); // same txHash "h1"

    expect(second.status).toBe("duplicate_noop");
    const variant = await t.run((ctx) => ctx.db.get(variantId));
    expect(variant?.inventory).toBe(4); // not 3
    const payments = await t.run((ctx) => ctx.db.query("payments").collect());
    expect(payments).toHaveLength(1);
  });

  test("overpaid → fulfilled, full amount recorded", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t);
    const o = await createOrder(t, productId, variantId);
    const res = await t.mutation(internal.ton.recordTonPayment, pay({ amountNano: "12000000000" }));
    expect(res.status).toBe("paid");
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.amountPaidNano).toBe("12000000000");
  });
});

describe("TON — failure modes are handled, never gameable", () => {
  test("underpaid → order held in `underpaid`; topping up to the total fulfills", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t);
    const o = await createOrder(t, productId, variantId);

    const first = await t.mutation(internal.ton.recordTonPayment, pay({ txHash: "h1", amountNano: "6000000000" }));
    expect(first.status).toBe("underpaid");
    let ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("underpaid");

    const second = await t.mutation(internal.ton.recordTonPayment, pay({ txHash: "h2", lt: "101", amountNano: "4000000000" }));
    expect(second.status).toBe("paid");
    ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("paid");
  });

  test("wrong memo → quarantined, no order credited", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t);
    const o = await createOrder(t, productId, variantId);

    const res = await t.mutation(internal.ton.recordTonPayment, pay({ comment: "not-our-memo" }));
    expect(res.status).toBe("quarantined_unmatched");
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("pending_payment"); // untouched
    const q = await t.run((ctx) => ctx.db.query("tonUnmatchedPayments").collect());
    expect(q).toHaveLength(1);
    expect(q[0].reason).toBe("no_order");
  });

  test("no memo → quarantined as no_memo", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t);
    await createOrder(t, productId, variantId);
    const res = await t.mutation(internal.ton.recordTonPayment, pay({ comment: undefined }));
    expect(res.status).toBe("quarantined_unmatched");
    const q = await t.run((ctx) => ctx.db.query("tonUnmatchedPayments").collect());
    expect(q[0].reason).toBe("no_memo");
  });

  test("payment after the window lapsed → order expires + funds quarantined (not silently fulfilled)", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t);
    const o = await createOrder(t, productId, variantId, -1000); // already expired

    const res = await t.mutation(internal.ton.recordTonPayment, pay({}));
    expect(res.status).toBe("late_expired");
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("expired");
    const shipments = await t.run((ctx) => ctx.db.query("shipments").collect());
    expect(shipments).toHaveLength(0); // never fulfilled
    const q = await t.run((ctx) => ctx.db.query("tonUnmatchedPayments").collect());
    expect(q[0].reason).toBe("expired");
  });

  test("expireTonOrders sweep: a lapsed pending order → expired, holds released", async () => {
    const t = convexTest(schema, modules);
    const { productId, variantId } = await setupShop(t);
    const o = await createOrder(t, productId, variantId, -1000);

    const res = await t.mutation(internal.ton.expireTonOrders, {});
    expect(res.expired).toBe(1);
    const ord = await t.run((ctx) => ctx.db.get(o.orderId));
    expect(ord?.status).toBe("expired");
    const active = await t.run((ctx) =>
      ctx.db.query("reservations").collect().then((rs) => rs.filter((r) => r.status === "active")),
    );
    expect(active).toHaveLength(0);
  });
});
