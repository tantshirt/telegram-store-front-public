import { httpRouter } from "convex/server";
import { tmaAuth } from "./auth";
import { telegramWebhook } from "./telegramWebhook";

/**
 * Convex HTTP routes (served at {CONVEX_SITE_URL}).
 *
 * - POST /tma/auth — validate Telegram initData, mint a session.
 * - POST /telegram/webhook — Stars `successful_payment` (digital rail), secret-token
 *   verified (NFR-10), exactly-once fulfillment (FR-10).
 *
 * Physical payments settle on-chain in TON via a polling watcher (convex/ton.ts), so
 * there's no inbound payment webhook for that rail.
 */
const http = httpRouter();

http.route({
  path: "/tma/auth",
  method: "POST",
  handler: tmaAuth,
});

http.route({
  path: "/telegram/webhook",
  method: "POST",
  handler: telegramWebhook,
});

export default http;
