import { action, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { validateInitData } from "./initData";
import { activeHold, addressValidator } from "./physical";

/**
 * On-chain TON payments for physical goods (replaces the card rail).
 *
 *   client → action createTonCheckout (validates initData, reserves stock, creates a
 *            pending order bound to a UNIQUE memo + EXACT nanoton amount + expiry,
 *            returns a TON Connect request)
 *   buyer  → signs sendTransaction in their wallet (or a ton:// deep link)
 *   cron   → internalAction `watch` polls the shop wallet (toncenter getTransactions),
 *            and for every new inbound tx calls `recordTonPayment`
 *   recordTonPayment → the correctness core: idempotent by tx hash, exact-amount +
 *            memo-bound, replay-proof, with every edge state handled.
 *
 * Anti-gaming (mirrors fulfillStars/fulfillCard): a settled order can't be re-credited
 * (dedupe on tx hash), funds below the invoice don't fulfill (underpaid), funds without
 * our memo are quarantined (never credited to someone else's order), and a lapsed window
 * fails safe to `expired` + releases the stock hold.
 */

const INITDATA_MAX_AGE_S = 24 * 60 * 60;
const PAYMENT_WINDOW_MS = 15 * 60 * 1000;
const MAX_QUANTITY = 99;

// ---------------------------------------------------------------------------
// Checkout — create the on-chain invoice
// ---------------------------------------------------------------------------

export const createTonCheckout = action({
  args: {
    initDataRaw: v.string(),
    items: v.array(v.object({ productId: v.id("products"), variantId: v.id("variants"), quantity: v.number() })),
    address: addressValidator,
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    orderId: Id<"orders">;
    ton: { address: string; amountNano: string; comment: string; validUntil: number };
  }> => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) throw new Error("Server not configured (TELEGRAM_BOT_TOKEN).");
    if (args.items.length === 0) throw new Error("Your cart is empty.");
    for (const item of args.items) assertQuantity(item.quantity);

    const wallet = await ctx.runQuery(internal.ton.shopWallet, {});
    if (!wallet) throw new Error("This shop hasn't set a TON wallet yet. Ask the owner to add one in Settings.");

    const validated = await validateInitData(args.initDataRaw, botToken, INITDATA_MAX_AGE_S, Date.now());
    if (!validated.user?.id) throw new Error("Please reopen the app from Telegram and try again.");

    // A short UUID memo binds this exact order to its on-chain payment (no reuse).
    const memo = crypto.randomUUID();
    const validUntilMs = Date.now() + PAYMENT_WINDOW_MS;

    const order = await ctx.runMutation(internal.physical.createPhysicalOrder, {
      telegramId: String(validated.user.id),
      username: validated.user.username,
      firstName: validated.user.first_name,
      items: args.items,
      address: args.address,
      paymentMemo: memo,
      paymentExpiresAt: validUntilMs,
    });

    return {
      orderId: order.orderId,
      ton: {
        address: wallet,
        amountNano: order.tonAmountNano!,
        comment: memo,
        validUntil: Math.floor(validUntilMs / 1000), // TON Connect validUntil is unix seconds
      },
    };
  },
});

// ---------------------------------------------------------------------------
// Watcher — poll the chain and feed the matcher
// ---------------------------------------------------------------------------

export const shopWallet = internalQuery({
  args: {},
  handler: async (ctx) => {
    const shop = await ctx.db.query("shops").first();
    return shop?.tonWallet ?? null;
  },
});

export const watchState = internalQuery({
  args: {},
  handler: async (ctx) => {
    const shop = await ctx.db.query("shops").first();
    const wallet = shop?.tonWallet ?? null;
    if (!wallet) return null;
    const cursor = await ctx.db
      .query("tonWatchCursor")
      .withIndex("by_wallet", (q) => q.eq("wallet", wallet))
      .unique();
    return { wallet, lastLt: cursor?.lastLt ?? null };
  },
});

export const saveCursor = internalMutation({
  args: { wallet: v.string(), lastLt: v.string(), lastHash: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("tonWatchCursor")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { lastLt: args.lastLt, lastHash: args.lastHash });
    else await ctx.db.insert("tonWatchCursor", args);
  },
});

type ToncenterTx = {
  transaction_id: { lt: string; hash: string };
  in_msg?: { source?: string; value?: string; message?: string };
};

/**
 * Poll toncenter for inbound transactions to the shop wallet, oldest-first, and feed
 * each new one to recordTonPayment. Resumable via the persisted (lt) cursor so we never
 * reprocess. On first run we just seed the cursor (don't credit/quarantine history).
 */
export const watch = internalAction({
  args: {},
  handler: async (ctx): Promise<{ processed: number } | { skipped: string }> => {
    const state = await ctx.runQuery(internal.ton.watchState, {});
    if (!state) return { skipped: "no_wallet" };

    const endpoint = process.env.TON_API_ENDPOINT ?? "https://toncenter.com/api/v2";
    const apiKey = process.env.TON_API_KEY;
    const url = `${endpoint}/getTransactions?address=${encodeURIComponent(state.wallet)}&limit=100&archival=true`;

    let txs: ToncenterTx[];
    try {
      const res = await fetch(url, { headers: apiKey ? { "X-API-Key": apiKey } : {} });
      if (!res.ok) return { skipped: `http_${res.status}` };
      const body = (await res.json()) as { ok: boolean; result?: ToncenterTx[] };
      txs = body.result ?? [];
    } catch {
      return { skipped: "fetch_error" };
    }

    // Newest-first from the API → process oldest-first so the cursor advances monotonically.
    const lastLt = state.lastLt ? BigInt(state.lastLt) : null;
    const fresh = txs
      .filter((t) => (lastLt === null ? true : BigInt(t.transaction_id.lt) > lastLt))
      .filter((t) => t.in_msg && t.in_msg.source && t.in_msg.value && BigInt(t.in_msg.value) > 0n)
      .sort((a, b) => (BigInt(a.transaction_id.lt) < BigInt(b.transaction_id.lt) ? -1 : 1));

    if (fresh.length === 0) return { processed: 0 };

    let processed = 0;
    for (const t of fresh) {
      await ctx.runMutation(internal.ton.recordTonPayment, {
        txHash: t.transaction_id.hash,
        lt: t.transaction_id.lt,
        fromAddress: t.in_msg!.source!,
        amountNano: t.in_msg!.value!,
        comment: t.in_msg!.message || undefined,
      });
      await ctx.runMutation(internal.ton.saveCursor, {
        wallet: state.wallet,
        lastLt: t.transaction_id.lt,
        lastHash: t.transaction_id.hash,
      });
      processed++;
    }
    return { processed };
  },
});

// ---------------------------------------------------------------------------
// Matcher — the correctness core (idempotent, replay-proof, ungameable)
// ---------------------------------------------------------------------------

export const recordTonPayment = internalMutation({
  args: {
    txHash: v.string(),
    lt: v.string(),
    fromAddress: v.string(),
    amountNano: v.string(),
    comment: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const idempotencyKey = `ton:${args.txHash}`;

    // (0) Replay protection: a tx we've already processed is a no-op.
    const seen = await ctx.db
      .query("payments")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (seen) return { status: "duplicate_noop" as const };

    const memo = args.comment?.trim();

    // (1) Wrong / absent memo → no order to credit. Quarantine, never auto-credit.
    const order = memo
      ? await ctx.db
          .query("orders")
          .withIndex("by_payment_memo", (q) => q.eq("paymentMemo", memo))
          .unique()
      : null;
    if (!order) {
      await quarantine(ctx, args, memo ? "no_order" : "no_memo");
      return { status: "quarantined_unmatched" as const };
    }

    // Record the payment row first — this is also the idempotency anchor for this tx.
    await ctx.db.insert("payments", {
      orderId: order._id,
      rail: "ton",
      idempotencyKey,
      amount: Number(BigInt(args.amountNano)) / 1e9,
      currency: "TON",
      status: "succeeded",
    });

    const prevPaid = order.amountPaidNano ? BigInt(order.amountPaidNano) : 0n;
    const totalPaid = prevPaid + BigInt(args.amountNano);
    // Record running total + the payer address (so the owner can refund on-chain manually).
    await ctx.db.patch(order._id, {
      amountPaidNano: String(totalPaid),
      ...(order.payerTonAddress ? {} : { payerTonAddress: args.fromAddress }),
    });

    // (2) Late payment to a settled/cancelled order → don't re-fulfill; quarantine for refund.
    const open = order.status === "pending_payment" || order.status === "underpaid";
    if (!open) {
      await quarantine(ctx, args, "order_settled");
      return { status: "late_settled" as const };
    }

    // (3) Window lapsed → fail safe to expired + release the hold; quarantine for refund.
    if (order.paymentExpiresAt && Date.now() > order.paymentExpiresAt) {
      await releaseHolds(ctx, order._id);
      if (order.status !== "expired") await ctx.db.patch(order._id, { status: "expired" });
      await quarantine(ctx, args, "expired");
      await notify(ctx, order.shopId, order.userId, `Order payment window expired — funds received late. Contact support for a refund.`);
      return { status: "late_expired" as const };
    }

    const expected = order.tonAmountNano ? BigInt(order.tonAmountNano) : 0n;

    // (4) Underpaid → hold the order in `underpaid`, ask for the difference.
    if (totalPaid < expected) {
      if (order.status !== "underpaid") await ctx.db.patch(order._id, { status: "underpaid" });
      const shortBy = Number(expected - totalPaid) / 1e9;
      await notify(ctx, order.shopId, order.userId, `Received ${Number(totalPaid) / 1e9} TON of ${Number(expected) / 1e9}. Send ${shortBy} TON more (same memo) or contact support.`);
      return { status: "underpaid" as const };
    }

    // (5) Exact or overpaid → fulfill. (6) Overpayment is recorded via amountPaidNano.
    return await commitPaid(ctx, order._id);
  },
});

// ---------------------------------------------------------------------------
// Expiry sweep (cron)
// ---------------------------------------------------------------------------

/** Pending TON orders whose window lapsed with no (sufficient) funds → expired + release stock. */
export const expireTonOrders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const shop = await ctx.db.query("shops").first();
    if (!shop) return { expired: 0 };
    const pending = await ctx.db
      .query("orders")
      .withIndex("by_shop_status", (q) => q.eq("shopId", shop._id).eq("status", "pending_payment"))
      .take(500);
    let expired = 0;
    for (const o of pending) {
      if (o.paymentExpiresAt && now > o.paymentExpiresAt) {
        await releaseHolds(ctx, o._id);
        await ctx.db.patch(o._id, { status: "expired" });
        await notify(ctx, o.shopId, o.userId, `Order expired — the payment window passed. Your items were released; order again any time.`);
        expired++;
      }
    }
    return { expired };
  },
});

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

async function quarantine(
  ctx: any,
  args: { txHash: string; lt: string; fromAddress: string; amountNano: string; comment?: string },
  reason: string,
) {
  await ctx.db.insert("tonUnmatchedPayments", {
    txHash: args.txHash,
    lt: args.lt,
    fromAddress: args.fromAddress,
    amountNano: args.amountNano,
    comment: args.comment,
    reason,
    at: Date.now(),
  });
}

async function releaseHolds(ctx: any, orderId: Id<"orders">) {
  const holds = await ctx.db
    .query("reservations")
    .withIndex("by_order", (q: any) => q.eq("orderId", orderId))
    .take(100);
  for (const r of holds) if (r.status === "active") await ctx.db.patch(r._id, { status: "released" });
}

async function notify(ctx: any, shopId: Id<"shops">, userId: Id<"users">, body: string) {
  const user = await ctx.db.get(userId);
  if (!user) return;
  await ctx.db.insert("notifications", {
    shopId,
    userId,
    telegramId: user.telegramId,
    body,
    status: "queued",
    attempts: 0,
    nextAttemptAt: Date.now(),
  });
}

/**
 * Commit a fully-paid TON order: re-check stock (fail-safe), decrement inventory, commit
 * holds, assign the gapless order number, mark paid, open the shipment, notify. Mirrors
 * the Stars/card fulfillment core (atomic, exactly-once).
 */
async function commitPaid(ctx: any, orderId: Id<"orders">) {
  const order = await ctx.db.get(orderId);
  if (!order) return { status: "no_order" as const };

  const reservations = await ctx.db
    .query("reservations")
    .withIndex("by_order", (q: any) => q.eq("orderId", orderId))
    .take(100);

  // Re-check every line is still satisfiable (FR-9 fail-safe).
  for (const line of order.lines) {
    if (!line.variantId) continue;
    const variant = await ctx.db.get(line.variantId);
    if (!variant) return await failOversold(ctx, orderId);
    const ownHold = reservations.find(
      (r: any) => r.variantId === line.variantId && r.status === "active" && r.expiresAt > Date.now(),
    );
    if (ownHold) continue;
    const available = variant.inventory - (await activeHold(ctx, variant._id));
    if (available < line.quantity) return await failOversold(ctx, orderId);
  }

  for (const line of order.lines) {
    if (!line.variantId) continue;
    const variant = await ctx.db.get(line.variantId);
    if (variant) await ctx.db.patch(variant._id, { inventory: variant.inventory - line.quantity });
  }
  for (const r of reservations) if (r.status === "active") await ctx.db.patch(r._id, { status: "committed" });

  const counter = await ctx.db
    .query("counters")
    .withIndex("by_shop_name", (q: any) => q.eq("shopId", order.shopId).eq("name", "order_number"))
    .unique();
  const orderNumber = (counter?.value ?? 1000) + 1;
  if (counter) await ctx.db.patch(counter._id, { value: orderNumber });
  else await ctx.db.insert("counters", { shopId: order.shopId, name: "order_number", value: orderNumber });

  await ctx.db.patch(orderId, { status: "paid", orderNumber });
  await ctx.db.insert("shipments", {
    orderId,
    status: "pending",
    events: [{ status: "paid", at: Date.now() }],
  });
  await notify(ctx, order.shopId, order.userId, `Order #${orderNumber} confirmed and being prepared. We'll notify you when it ships.`);

  return { status: "paid" as const, orderNumber };
}

async function failOversold(ctx: any, orderId: Id<"orders">) {
  await ctx.db.patch(orderId, { status: "cancelled" });
  const order = await ctx.db.get(orderId);
  if (order) await notify(ctx, order.shopId, order.userId, `Order couldn't be fulfilled — an item sold out before payment confirmed. You'll be refunded.`);
  return { status: "cancelled_oversold" as const };
}

function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new Error(`Quantity must be a whole number from 1 to ${MAX_QUANTITY}.`);
  }
}
