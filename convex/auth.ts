import { httpAction, internalMutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { validateInitData, InitDataError } from "./initData";

/**
 * Telegram-native authentication (FR-1, NFR-3).
 *
 * Flow:
 *   client (lib/tma.ts) → POST /api/tma-auth (Next proxy, sets cookie)
 *                       → POST {CONVEX_SITE_URL}/tma/auth  (this httpAction)
 *
 * The httpAction validates initData, then delegates persistence to a mutation
 * (httpActions have no ctx.db). The session token + expiry are generated HERE
 * (action context allows crypto/randomness) and passed into the mutation, which
 * stays deterministic.
 */

const SESSION_TTL_MS = 60 * 60 * 1000; // 60 min, short-lived (silent re-auth on expiry)
const INITDATA_MAX_AGE_S = 24 * 60 * 60; // 24h freshness window

export const tmaAuth = httpAction(async (ctx, request) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) return jsonError(500, "Server is missing TELEGRAM_BOT_TOKEN.");

  let initDataRaw = "";
  try {
    const body = (await request.json()) as { initDataRaw?: string };
    initDataRaw = body.initDataRaw ?? "";
  } catch {
    return jsonError(400, "Invalid JSON body.");
  }
  if (!initDataRaw) return jsonError(400, "Missing initDataRaw.");

  let validated;
  try {
    validated = await validateInitData(initDataRaw, botToken, INITDATA_MAX_AGE_S, Date.now());
  } catch (e) {
    // Tone: name the likely cause (the DX promise) without leaking internals.
    const reason = e instanceof InitDataError ? e.message : "validation failed";
    return jsonError(
      401,
      "Couldn't verify your Telegram session. This is usually a wrong bot token or a device clock " +
        `that's out of sync — check both and reopen. (${reason})`,
    );
  }

  if (!validated.user?.id) return jsonError(401, "initData did not include a Telegram user.");

  const token = crypto.randomUUID();
  const expiresAt = Date.now() + SESSION_TTL_MS;

  const { user } = await ctx.runMutation(internal.auth.upsertUserAndSession, {
    telegramId: String(validated.user.id),
    username: validated.user.username,
    firstName: validated.user.first_name,
    token,
    expiresAt,
  });

  return Response.json({ token, expiresAt, user });
});

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Upsert the Telegram user and create a session. Deterministic (token/expiry passed in).
 * INTERNAL: only callable from `tmaAuth` after server-side initData HMAC validation.
 * Must never be public — a public version would let any client mint a session for any
 * telegramId, bypassing auth entirely.
 */
export const upsertUserAndSession = internalMutation({
  args: {
    telegramId: v.string(),
    username: v.optional(v.string()),
    firstName: v.optional(v.string()),
    token: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_telegram_id", (q) => q.eq("telegramId", args.telegramId))
      .unique();

    let userId;
    if (existing) {
      userId = existing._id;
      await ctx.db.patch(userId, { username: args.username, firstName: args.firstName });
    } else {
      userId = await ctx.db.insert("users", {
        telegramId: args.telegramId,
        username: args.username,
        firstName: args.firstName,
      });
    }

    await ctx.db.insert("sessions", {
      userId,
      token: args.token,
      expiresAt: args.expiresAt,
    });

    const user = await ctx.db.get(userId);
    return { user };
  },
});

/**
 * Resolve a buyer session token → the buyer's userId. Throws if missing/expired.
 * The buyer mirror of `requireOwner` (convex/owner.ts) — gates reactive buyer
 * queries like `orders.myOrders` so the Mini App can show a real order history.
 */
export async function requireBuyer(ctx: QueryCtx | MutationCtx, token: string): Promise<Id<"users">> {
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (!session || session.expiresAt < Date.now()) {
    throw new Error("Your session expired — reopen the store from Telegram.");
  }
  return session.userId;
}

/** Resolve a session token to its user, or null if missing/expired. Used to gate authed calls. */
export const getSession = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!session || session.expiresAt < Date.now()) return null;

    const user = await ctx.db.get(session.userId);
    return user ? { user, expiresAt: session.expiresAt } : null;
  },
});
