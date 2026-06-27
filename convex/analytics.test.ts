/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

/** Seed a shop + a valid owner session token. */
async function setupOwner(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", { name: "S", currency: "XTR", providerPack: "generic" });
    const token = "owner-token";
    await ctx.db.insert("ownerSessions", { shopId, token, expiresAt: Date.now() + 60 * 60_000 });
    return { shopId, token };
  });
}

async function makeUser(t: ReturnType<typeof convexTest>, telegramId: string, username?: string) {
  return await t.run((ctx) => ctx.db.insert("users", { telegramId, username }));
}

async function makeProduct(t: ReturnType<typeof convexTest>, shopId: Id<"shops">, name: string, isActive = true) {
  return await t.run((ctx) =>
    ctx.db.insert("products", {
      shopId,
      name,
      description: "d",
      type: "physical",
      price: 10,
      currency: "XTR",
      galleryImages: [],
      isActive,
    }),
  );
}

async function makeOrder(
  t: ReturnType<typeof convexTest>,
  shopId: Id<"shops">,
  userId: Id<"users">,
  opts: {
    status?: "paid" | "refunded" | "pending_payment";
    total?: number;
    currency?: string;
    lines?: { productId: Id<"products">; quantity: number; unitPrice: number; currency?: string }[];
  } = {},
) {
  const { status = "paid", total = 100, currency = "XTR", lines = [] } = opts;
  return await t.run((ctx) =>
    ctx.db.insert("orders", {
      shopId,
      userId,
      status,
      total,
      currency,
      lines: lines.map((l) => ({
        productId: l.productId,
        type: "physical" as const,
        unitPrice: l.unitPrice,
        currency: l.currency ?? currency,
        quantity: l.quantity,
      })),
    }),
  );
}

describe("analytics.earnings — per currency, refund-aware", () => {
  test("Stars and TON stay in separate lanes; refunds are excluded from earnings", async () => {
    const t = convexTest(schema, modules);
    const { shopId, token } = await setupOwner(t);
    const u = await makeUser(t, "1");

    await makeOrder(t, shopId, u, { status: "paid", total: 100, currency: "XTR" });
    await makeOrder(t, shopId, u, { status: "paid", total: 5, currency: "TON" });
    await makeOrder(t, shopId, u, { status: "refunded", total: 50, currency: "XTR" });
    await makeOrder(t, shopId, u, { status: "pending_payment", total: 999, currency: "XTR" });

    const res = await t.query(api.analytics.earnings, { token, range: "30d" });
    const xtr = res.currencies.find((c) => c.currency === "XTR")!;
    const ton = res.currencies.find((c) => c.currency === "TON")!;

    // Earnings exclude the refunded and the still-pending order.
    expect(xtr.earnings).toBe(100);
    expect(xtr.refunded).toBe(50);
    expect(xtr.orderCount).toBe(1);
    // Different unit — never folded into the Stars number.
    expect(ton.earnings).toBe(5);
    // No accidental cross-currency sum anywhere.
    expect(res.currencies).toHaveLength(2);
  });

  test("empty shop returns no currency lanes", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);
    const res = await t.query(api.analytics.earnings, { token, range: "7d" });
    expect(res.currencies).toEqual([]);
  });
});

describe("analytics.productPerformance — units, revenue, dead stock", () => {
  test("ranks sellers by revenue and flags active products with no sales", async () => {
    const t = convexTest(schema, modules);
    const { shopId, token } = await setupOwner(t);
    const u = await makeUser(t, "1");
    const hot = await makeProduct(t, shopId, "Hot");
    const dud = await makeProduct(t, shopId, "Dud"); // active, never sold

    await makeOrder(t, shopId, u, {
      total: 60,
      lines: [{ productId: hot, quantity: 3, unitPrice: 20 }],
    });

    const res = await t.query(api.analytics.productPerformance, { token, range: "30d" });
    expect(res.top[0].name).toBe("Hot");
    expect(res.top[0].units).toBe(3);
    expect(res.top[0].revenue).toBe(60);
    expect(res.deadStock.map((d) => d.name)).toContain("Dud");
  });
});

describe("analytics.customerBehavior — new vs returning, repeat rate", () => {
  // NOTE: convex-test stamps real `_creationTime` and ignores fake timers, so we
  // can't backdate an order before the window to exercise the "returning" branch
  // here. We assert the same-window case (correctly all-new — guarding the
  // `firstAt >= since` direction from being flipped) plus repeat rate + ranking,
  // which don't depend on creation time.
  test("repeat rate counts 2+ order customers; same-window buyers are new; top spender ranks first", async () => {
    const t = convexTest(schema, modules);
    const { shopId, token } = await setupOwner(t);
    const loyal = await makeUser(t, "loyal", "loyal");
    const oneOff = await makeUser(t, "oneoff", "oneoff");

    await makeOrder(t, shopId, loyal, { total: 40 });
    await makeOrder(t, shopId, loyal, { total: 60 });
    await makeOrder(t, shopId, oneOff, { total: 30 });

    const res = await t.query(api.analytics.customerBehavior, { token, range: "7d" });
    expect(res.totalCustomers).toBe(2);
    expect(res.newCustomers).toBe(2); // both first-ordered inside the window
    expect(res.returningCustomers).toBe(0);
    expect(res.repeatRate).toBeCloseTo(0.5); // 1 of 2 customers has 2+ orders
    expect(res.topCustomers[0].label).toBe("@loyal"); // most orders first
    expect(res.topCustomers[0].orders).toBe(2);
  });

  test("empty shop reports zeros", async () => {
    const t = convexTest(schema, modules);
    const { token } = await setupOwner(t);
    const res = await t.query(api.analytics.customerBehavior, { token, range: "7d" });
    expect(res.totalCustomers).toBe(0);
    expect(res.newCustomers).toBe(0);
    expect(res.repeatRate).toBe(0);
    expect(res.topCustomers).toEqual([]);
  });
});
