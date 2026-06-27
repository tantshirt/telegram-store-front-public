import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import * as telegram from "./telegram";

/**
 * Transactional notification outbox drain (A7, FR-19, NFR-4).
 *
 * Notifications are enqueued inside the mutation that produced the event (e.g.
 * fulfillStars) — never fire-and-forget. This action drains the queue with
 * exponential backoff; after MAX_ATTEMPTS a row is marked `failed` and surfaced
 * to the owner (Slice 2). Driven by a cron (see crons.ts).
 */

const MAX_ATTEMPTS = 5;
const BATCH = 25;
const BACKOFF_BASE_MS = 30_000; // 30s, 60s, 120s, ...

export const drain = internalAction({
  args: {},
  handler: async (ctx): Promise<{ processed: number }> => {
    const due = await ctx.runQuery(internal.notifications.getDue, { now: Date.now(), limit: BATCH });
    for (const n of due) {
      try {
        await telegram.sendMessage(n.telegramId, n.body);
        await ctx.runMutation(internal.notifications.markSent, { id: n._id });
      } catch (err) {
        console.error("outbox send failed", n._id, err);
        await ctx.runMutation(internal.notifications.markRetry, { id: n._id });
      }
    }
    return { processed: due.length };
  },
});

export const getDue = internalQuery({
  args: { now: v.number(), limit: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("notifications")
      .withIndex("by_status_next", (q) => q.eq("status", "queued").lte("nextAttemptAt", args.now))
      .take(args.limit);
  },
});

export const markSent = internalMutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: "sent" });
  },
});

export const markRetry = internalMutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, args) => {
    const n = await ctx.db.get(args.id);
    if (!n) return;
    const attempts = n.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await ctx.db.patch(args.id, { status: "failed", attempts });
    } else {
      const delay = BACKOFF_BASE_MS * 2 ** (attempts - 1);
      await ctx.db.patch(args.id, { attempts, nextAttemptAt: Date.now() + delay });
    }
  },
});
