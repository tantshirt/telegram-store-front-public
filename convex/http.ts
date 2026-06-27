import { httpRouter } from "convex/server";
import { tmaAuth } from "./auth";
import { telegramWebhook } from "./telegramWebhook";
import { stripeWebhook } from "./stripeWebhook";

/**
 * Convex HTTP routes (served at {CONVEX_SITE_URL}).
 *
 * Slice 1 (auth): POST /tma/auth — validate Telegram initData, mint a session.
 * Slice 1 (A5, next): POST /telegram/webhook — Stars `successful_payment`,
 *   secret-token verified (NFR-10), exactly-once fulfillment (FR-10).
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

http.route({
  path: "/stripe/webhook",
  method: "POST",
  handler: stripeWebhook,
});

export default http;
