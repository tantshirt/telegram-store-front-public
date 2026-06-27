import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireOwner } from "./owner";

/**
 * Owner analytics (v1) — earnings, product performance, customer behaviour.
 *
 * Scope decided in planning: ORDER-DERIVED metrics only (no PostHog funnel),
 * computed ON READ behind a single seam. Everything that touches money goes
 * through `aggregateOrders` so the day a full scan starts hurting, that one
 * helper gets swapped for a write-time rollup and no query above it changes.
 *
 * Two invariants run through all of it:
 *  - PER CURRENCY, never summed. A shop can take Telegram Stars (XTR) and TON in
 *    the same breath; ⭐ and TON are different units and adding them is a lie.
 *  - REFUND-AWARE. A refunded order moves to status "refunded" (see refunds.ts),
 *    so it simply drops out of revenue — excluding by status IS the refund maths.
 *
 * Reads are date-bounded on the existing `by_shop` index: Convex appends
 * `_creationTime` to every index, so `.eq(shopId).gte(_creationTime, since)` is a
 * real range scan — no new index needed.
 */

// Statuses that represent money actually captured (mirrors owner.overview).
const REVENUE_STATUSES = new Set(["paid", "processing", "shipped", "completed"]);

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type Range = "today" | "7d" | "30d";

const rangeArg = v.union(v.literal("today"), v.literal("7d"), v.literal("30d"));

/** Window + sparkline bucketing for each range. `today` is a rolling 24h, like overview. */
function rangeConfig(range: Range): { windowMs: number; bucketMs: number; buckets: number } {
  if (range === "today") return { windowMs: DAY_MS, bucketMs: HOUR_MS, buckets: 24 };
  if (range === "7d") return { windowMs: 7 * DAY_MS, bucketMs: DAY_MS, buckets: 7 };
  return { windowMs: 30 * DAY_MS, bucketMs: DAY_MS, buckets: 30 };
}

type CurrencyTotals = { earnings: number; refunded: number; orderCount: number };

/**
 * THE SEAM. Load the shop's orders in [since, until) once, split revenue from
 * refunds, and total per currency. Returns the raw revenue orders too so callers
 * (product, customer, sparkline) reuse the same scan instead of re-querying.
 */
async function aggregateOrders(
  ctx: QueryCtx,
  shopId: Id<"shops">,
  since: number,
  until: number,
): Promise<{ revenueOrders: Doc<"orders">[]; byCurrency: Record<string, CurrencyTotals> }> {
  const windowOrders = await ctx.db
    .query("orders")
    .withIndex("by_shop", (q) =>
      q.eq("shopId", shopId).gte("_creationTime", since).lt("_creationTime", until),
    )
    .take(1000);

  const revenueOrders: Doc<"orders">[] = [];
  const byCurrency: Record<string, CurrencyTotals> = {};
  const bucket = (c: string): CurrencyTotals =>
    (byCurrency[c] ??= { earnings: 0, refunded: 0, orderCount: 0 });

  for (const o of windowOrders) {
    if (REVENUE_STATUSES.has(o.status)) {
      const t = bucket(o.currency);
      t.earnings += o.total;
      t.orderCount += 1;
      revenueOrders.push(o);
    } else if (o.status === "refunded") {
      bucket(o.currency).refunded += o.total;
    }
  }
  return { revenueOrders, byCurrency };
}

/**
 * Earnings per currency for the range, the previous equal-length window (for a
 * delta), and a per-currency sparkline series. Stars and TON stay in separate
 * lanes end to end.
 */
export const earnings = query({
  args: { token: v.string(), range: rangeArg },
  handler: async (ctx, { token, range }) => {
    const shopId = await requireOwner(ctx, token);
    const { windowMs, bucketMs, buckets } = rangeConfig(range);
    const now = Date.now();
    const since = now - windowMs;
    const prevSince = since - windowMs;

    // `now + 1` so the half-open [since, until) range includes an order created
    // in this very millisecond; the previous window stays exclusive at `since`.
    const current = await aggregateOrders(ctx, shopId, since, now + 1);
    const previous = await aggregateOrders(ctx, shopId, prevSince, since);

    // Per-currency sparkline: drop each revenue order into a time bucket.
    const series: Record<string, number[]> = {};
    for (const o of current.revenueOrders) {
      const arr = (series[o.currency] ??= new Array(buckets).fill(0));
      const i = Math.min(buckets - 1, Math.max(0, Math.floor((o._creationTime - since) / bucketMs)));
      arr[i] += o.total;
    }

    const currencies = Object.keys(current.byCurrency)
      .map((currency) => {
        const c = current.byCurrency[currency];
        const p = previous.byCurrency[currency];
        return {
          currency,
          earnings: c.earnings,
          refunded: c.refunded,
          orderCount: c.orderCount,
          prevEarnings: p?.earnings ?? 0,
          series: series[currency] ?? new Array(buckets).fill(0),
        };
      })
      .sort((a, b) => b.earnings - a.earnings);

    return { range, buckets, currencies };
  },
});

/**
 * Product performance over the range: units sold + revenue per product (from the
 * line snapshots, never re-read from the live catalog), top sellers first, plus a
 * dead-stock list — active products that sold nothing in the window.
 */
export const productPerformance = query({
  args: { token: v.string(), range: rangeArg },
  handler: async (ctx, { token, range }) => {
    const shopId = await requireOwner(ctx, token);
    const { windowMs } = rangeConfig(range);
    const now = Date.now();
    const { revenueOrders } = await aggregateOrders(ctx, shopId, now - windowMs, now + 1);

    // Group line items by product. A product carries one currency, so revenue
    // stays single-currency per product.
    const tally = new Map<Id<"products">, { units: number; revenue: number; currency: string }>();
    for (const o of revenueOrders) {
      for (const line of o.lines) {
        const row = tally.get(line.productId) ?? { units: 0, revenue: 0, currency: line.currency };
        row.units += line.quantity;
        row.revenue += line.unitPrice * line.quantity;
        tally.set(line.productId, row);
      }
    }

    const sold = await Promise.all(
      [...tally.entries()].map(async ([productId, row]) => {
        const p = await ctx.db.get(productId);
        return {
          productId,
          name: p?.name ?? "(deleted product)",
          coverUrl: p?.coverImage ? await ctx.storage.getUrl(p.coverImage) : null,
          units: row.units,
          revenue: row.revenue,
          currency: row.currency,
        };
      }),
    );
    sold.sort((a, b) => b.revenue - a.revenue);

    // Dead stock: active products with zero sales this window.
    const activeProducts = await ctx.db
      .query("products")
      .withIndex("by_shop_active", (q) => q.eq("shopId", shopId).eq("isActive", true))
      .take(500);
    const deadStock = activeProducts
      .filter((p) => !tally.has(p._id))
      .map((p) => ({ productId: p._id, name: p.name }));

    return { top: sold.slice(0, 10), deadStock, soldCount: sold.length };
  },
});

/**
 * Customer behaviour: new vs returning in the window, repeat-purchase rate, AOV
 * per currency, and a top-spenders list. "New vs returning" needs each buyer's
 * FIRST-EVER order, so this reads the shop's full revenue history once (not just
 * the window) — the one place a windowed scan can't answer the question.
 */
export const customerBehavior = query({
  args: { token: v.string(), range: rangeArg },
  handler: async (ctx, { token, range }) => {
    const shopId = await requireOwner(ctx, token);
    const { windowMs } = rangeConfig(range);
    const now = Date.now();
    const since = now - windowMs;

    const allOrders = await ctx.db
      .query("orders")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .take(2000);
    const revenue = allOrders.filter((o) => REVENUE_STATUSES.has(o.status));

    // Per-customer lifetime: order count, first-order time, spend by currency.
    type Cust = { orders: number; firstAt: number; spend: Record<string, number>; userId: Id<"users"> };
    const byUser = new Map<Id<"users">, Cust>();
    for (const o of revenue) {
      const c = byUser.get(o.userId) ?? { orders: 0, firstAt: o._creationTime, spend: {}, userId: o.userId };
      c.orders += 1;
      c.firstAt = Math.min(c.firstAt, o._creationTime);
      c.spend[o.currency] = (c.spend[o.currency] ?? 0) + o.total;
      byUser.set(o.userId, c);
    }

    // Window-scoped: who ordered in the window, and were they new or returning?
    const windowOrders = revenue.filter((o) => o._creationTime >= since);
    const buyersInWindow = new Set(windowOrders.map((o) => o.userId));
    let newCustomers = 0;
    let returningCustomers = 0;
    for (const userId of buyersInWindow) {
      const c = byUser.get(userId)!;
      if (c.firstAt >= since) newCustomers += 1;
      else returningCustomers += 1;
    }

    // AOV per currency, over the window.
    const aov: Record<string, { total: number; count: number }> = {};
    for (const o of windowOrders) {
      const a = (aov[o.currency] ??= { total: 0, count: 0 });
      a.total += o.total;
      a.count += 1;
    }
    const avgOrderValue = Object.entries(aov).map(([currency, a]) => ({
      currency,
      value: a.count ? a.total / a.count : 0,
    }));

    // Repeat-purchase rate for the selected range: buyers active in this window
    // whose lifetime order count is now 2+.
    const totalCustomers = byUser.size;
    const repeatCustomersInWindow = [...buyersInWindow].filter((userId) => (byUser.get(userId)?.orders ?? 0) >= 2).length;
    const repeatRate = buyersInWindow.size ? repeatCustomersInWindow / buyersInWindow.size : 0;

    // Top spenders in the selected window (identifiable — owner-facing).
    type WindowCust = { orders: number; spend: Record<string, number>; userId: Id<"users"> };
    const byWindowUser = new Map<Id<"users">, WindowCust>();
    for (const o of windowOrders) {
      const c = byWindowUser.get(o.userId) ?? { orders: 0, spend: {}, userId: o.userId };
      c.orders += 1;
      c.spend[o.currency] = (c.spend[o.currency] ?? 0) + o.total;
      byWindowUser.set(o.userId, c);
    }
    const ranked = [...byWindowUser.values()]
      .sort((a, b) => {
        if (b.orders !== a.orders) return b.orders - a.orders;
        const sa = Object.values(a.spend).reduce((s, n) => s + n, 0);
        const sb = Object.values(b.spend).reduce((s, n) => s + n, 0);
        return sb - sa;
      })
      .slice(0, 5);
    const topCustomers = await Promise.all(
      ranked.map(async (c) => {
        const u = await ctx.db.get(c.userId);
        const label = u?.username ? `@${u.username}` : u?.firstName ?? "Telegram buyer";
        return {
          label,
          orders: c.orders,
          spend: Object.entries(c.spend).map(([currency, amount]) => ({ currency, amount })),
        };
      }),
    );

    return {
      newCustomers,
      returningCustomers,
      repeatRate,
      totalCustomers,
      avgOrderValue,
      topCustomers,
    };
  },
});
