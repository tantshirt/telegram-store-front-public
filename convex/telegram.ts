/**
 * Telegram Bot API client (A8). Plain async helpers (not Convex functions) used by
 * actions/httpActions via `fetch`. The bot token must be set in the CONVEX environment:
 *
 *   bunx convex env set TELEGRAM_BOT_TOKEN <token>
 *
 * (Convex functions read process.env from the deployment's env, not your local .env.)
 */

function botToken(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN not set in the Convex environment.");
  return t;
}

async function callApi<T>(method: string, body: unknown): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!data.ok) throw new Error(`Telegram ${method} failed: ${data.description ?? res.status}`);
  return data.result as T;
}

/** Create a Stars (XTR) invoice link. `amount` is the integer number of Stars. */
export function createStarsInvoiceLink(args: {
  title: string;
  description: string;
  payload: string;
  amount: number;
}): Promise<string> {
  return callApi<string>("createInvoiceLink", {
    title: args.title,
    description: args.description,
    payload: args.payload,
    currency: "XTR",
    prices: [{ label: args.title, amount: args.amount }],
    // provider_token is omitted/empty for Stars digital goods.
  });
}

/** Answer a pre_checkout_query within Telegram's ~10s window (FR-8). */
export function answerPreCheckoutQuery(
  preCheckoutQueryId: string,
  ok: boolean,
  errorMessage?: string,
): Promise<boolean> {
  return callApi<boolean>("answerPreCheckoutQuery", {
    pre_checkout_query_id: preCheckoutQueryId,
    ok,
    ...(ok ? {} : { error_message: errorMessage ?? "This order is no longer available." }),
  });
}

/** Send a bot DM (used by the notification outbox). */
export function sendMessage(chatId: string, text: string): Promise<unknown> {
  return callApi("sendMessage", { chat_id: chatId, text });
}

/** Refund a Stars payment to the original rail (auto-refund of duplicate/mismatched charges; FR-10/FR-17). */
export function refundStarPayment(userId: string, chargeId: string): Promise<boolean> {
  return callApi<boolean>("refundStarPayment", {
    user_id: Number(userId),
    telegram_payment_charge_id: chargeId,
  });
}
