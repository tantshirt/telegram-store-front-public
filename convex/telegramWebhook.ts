import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { verifyPayload } from "./payload";
import * as telegram from "./telegram";

/**
 * Telegram webhook (A5, FR-8/FR-10, NFR-10).
 *
 * Security: every request must carry the secret-token header that matches
 * TELEGRAM_WEBHOOK_SECRET (set when you register the webhook). Unverified payloads
 * are rejected and never fulfill an order.
 *
 * Handles:
 *   - pre_checkout_query  → validate against loaded state, answer within ~10s
 *   - successful_payment  → verify signed payload, fulfill exactly-once
 *
 * Always returns 200 to Telegram (errors are logged, not retried into a loop) —
 * EXCEPT a bad secret token, which is rejected 401.
 */
export const telegramWebhook = httpAction(async (ctx, request) => {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!expectedSecret || !botToken) {
    return new Response("server not configured", { status: 500 });
  }

  const gotSecret = request.headers.get("x-telegram-bot-api-secret-token");
  if (gotSecret !== expectedSecret) {
    return new Response("unauthorized", { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return new Response("bad json", { status: 200 });
  }

  try {
    // --- Pre-checkout: answer within Telegram's ~10s window ---
    if (update.pre_checkout_query) {
      const pcq = update.pre_checkout_query;
      const parsed = await verifyPayload(pcq.invoice_payload, botToken);
      if (!parsed) {
        await telegram.answerPreCheckoutQuery(pcq.id, false, "Invalid order.");
        return new Response("ok", { status: 200 });
      }
      const check = await ctx.runQuery(internal.payments.checkPreCheckout, {
        orderId: parsed.orderId as Id<"orders">,
        nonce: parsed.nonce,
        amount: pcq.total_amount,
        currency: pcq.currency,
      });
      await telegram.answerPreCheckoutQuery(pcq.id, check.ok, check.reason || undefined);
      return new Response("ok", { status: 200 });
    }

    // --- /paysupport: mandatory for Stars digital sellers (FR-8) ---
    const text = update.message?.text;
    const from = update.message?.from?.id;
    const chatId = update.message?.chat?.id;
    if (text && text.trim().startsWith("/paysupport") && from && chatId) {
      const orders = await ctx.runQuery(internal.payments.recentOrdersByTelegram, {
        telegramId: String(from),
      });
      const list = orders.length
        ? orders.map((o) => `• #${o.orderNumber ?? "—"} — ${o.status}`).join("\n")
        : "No recent orders found.";
      await telegram.sendMessage(
        String(chatId),
        `Your recent orders:\n${list}\n\nNeed a refund or help with an order? Reply here and the shop owner will assist.`,
      );
      return new Response("ok", { status: 200 });
    }

    // --- Successful payment: fulfill exactly-once ---
    const sp = update.message?.successful_payment;
    if (sp) {
      const parsed = await verifyPayload(sp.invoice_payload, botToken);
      if (!parsed) return new Response("ok", { status: 200 }); // unverifiable → never fulfill
      await ctx.runMutation(internal.payments.fulfillStars, {
        orderId: parsed.orderId as Id<"orders">,
        nonce: parsed.nonce,
        chargeId: sp.telegram_payment_charge_id,
        amount: sp.total_amount,
        currency: sp.currency,
      });
      return new Response("ok", { status: 200 });
    }
  } catch (err) {
    // Log to Convex; do not 500 into a Telegram retry storm for app-level errors.
    console.error("telegram webhook error", err);
  }

  return new Response("ok", { status: 200 });
});

// Minimal shapes for the updates we handle.
interface TelegramUpdate {
  pre_checkout_query?: {
    id: string;
    total_amount: number;
    currency: string;
    invoice_payload: string;
  };
  message?: {
    text?: string;
    from?: { id: number };
    chat?: { id: number };
    successful_payment?: {
      telegram_payment_charge_id: string;
      total_amount: number;
      currency: string;
      invoice_payload: string;
    };
  };
}
