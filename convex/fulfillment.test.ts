/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts", "!./**/*.d.ts"]);

async function setup(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const shopId = await ctx.db.insert("shops", { name: "S", currency: "USD", providerPack: "generic" });
    const token = "owner-token";
    await ctx.db.insert("ownerSessions", { shopId, token, expiresAt: Date.now() + 60_000 });
    const userId = await ctx.db.insert("users", { telegramId: "42" });
    const productId = await ctx.db.insert("products", {
      shopId, name: "Pin", description: "d", type: "physical", price: 10, currency: "USD", galleryImages: [], isActive: true,
    });
    const orderId = await ctx.db.insert("orders", {
      shopId, userId, status: "paid", orderNumber: 1001,
      lines: [{ productId, type: "physical" as const, unitPrice: 10, currency: "USD", quantity: 1 }],
      total: 13, currency: "USD", shippingAddress: { line1: "1 Main St" },
    });
    await ctx.db.insert("shipments", { orderId, status: "pending", events: [{ status: "paid", at: 1 }] });
    return { shopId, token, orderId };
  });
}

const shipment = (t: ReturnType<typeof convexTest>, orderId: Id<"orders">) =>
  t.run(async (ctx) => (await ctx.db.query("shipments").collect()).find((s) => s.orderId === orderId));

describe("FR-16 — order status derived from shipment status", () => {
  test("dispatch ⇒ shipped, deliver ⇒ completed", async () => {
    const t = convexTest(schema, modules);
    const { token, orderId } = await setup(t);

    await t.mutation(api.fulfillment.advanceShipment, { token, orderId, status: "dispatched" });
    expect((await t.run((ctx) => ctx.db.get(orderId)))?.status).toBe("shipped");

    await t.mutation(api.fulfillment.advanceShipment, { token, orderId, status: "delivered", podPhoto: "https://x/pod.jpg" });
    const order = await t.run((ctx) => ctx.db.get(orderId));
    expect(order?.status).toBe("completed");
    expect((await shipment(t, orderId))?.podPhoto).toBe("https://x/pod.jpg");
  });

  test("each advance appends a timeline event and enqueues a buyer notification", async () => {
    const t = convexTest(schema, modules);
    const { token, orderId } = await setup(t);
    await t.mutation(api.fulfillment.advanceShipment, { token, orderId, status: "dispatched" });

    const s = await shipment(t, orderId);
    expect(s?.events.map((e: { status: string }) => e.status)).toEqual(["paid", "dispatched"]);
    const notifs = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(notifs).toHaveLength(1);
    const audit = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(audit.some((a) => a.action === "shipment.dispatched")).toBe(true);
  });
});

describe("FR-15 — strict shipment FSM + tracking", () => {
  test("illegal transition is rejected", async () => {
    const t = convexTest(schema, modules);
    const { token, orderId } = await setup(t);
    // pending → returned is not allowed
    await expect(
      t.mutation(api.fulfillment.advanceShipment, { token, orderId, status: "returned" }),
    ).rejects.toThrow();
  });

  test("attachTracking: pasted link wins; carrier preset builds a URL", async () => {
    const t = convexTest(schema, modules);
    const { token, orderId } = await setup(t);

    await t.mutation(api.fulfillment.attachTracking, { token, orderId, carrier: "dhl", trackingNumber: "ABC123" });
    expect((await shipment(t, orderId))?.trackingUrl).toContain("dhl.com");

    await t.mutation(api.fulfillment.attachTracking, { token, orderId, trackingUrl: "https://paste/link", carrier: "dhl", trackingNumber: "ABC123" });
    expect((await shipment(t, orderId))?.trackingUrl).toBe("https://paste/link");
  });

  test("buyer-facing tracking and POD links must be HTTPS", async () => {
    const t = convexTest(schema, modules);
    const { token, orderId } = await setup(t);

    await expect(
      t.mutation(api.fulfillment.attachTracking, {
        token,
        orderId,
        trackingUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow("https");

    await t.mutation(api.fulfillment.advanceShipment, { token, orderId, status: "dispatched" });
    await expect(
      t.mutation(api.fulfillment.advanceShipment, {
        token,
        orderId,
        status: "delivered",
        podPhoto: "data:text/html,<script>alert(1)</script>",
      }),
    ).rejects.toThrow("https");
  });

  test("owner functions reject an invalid token", async () => {
    const t = convexTest(schema, modules);
    await setup(t);
    await expect(t.query(api.fulfillment.queue, { token: "bogus" })).rejects.toThrow();
  });
});
