import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { verifyPayload } from "./payload";
import * as stripe from "./stripe";

/**
 * Stripe webhook (FR-7/FR-10, NFR-10). Verifies the Stripe signature, then fulfills
 * the order exactly-once on `checkout.session.completed`. Unverified payloads never
 * fulfill. Always 200 except a bad signature (400).
 */
export const stripeWebhook = httpAction(async (ctx, request) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!webhookSecret || !stripeKey) return new Response("not configured", { status: 500 });

  const raw = await request.text();
  const ok = await stripe.verifyWebhookSignature(raw, request.headers.get("stripe-signature"), webhookSecret);
  if (!ok) return new Response("bad signature", { status: 400 });

  let event: StripeEvent;
  try {
    event = JSON.parse(raw) as StripeEvent;
  } catch {
    return new Response("bad json", { status: 200 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const parsed = session.client_reference_id
        ? await verifyPayload(session.client_reference_id, stripeKey)
        : null;
      if (parsed && session.payment_intent && session.amount_total != null) {
        await ctx.runMutation(internal.physical.fulfillCard, {
          orderId: parsed.orderId as Id<"orders">,
          nonce: parsed.nonce,
          paymentIntentId: session.payment_intent,
          amount: session.amount_total,
          currency: session.currency ?? "",
        });
      }
    }
  } catch (err) {
    console.error("stripe webhook error", err);
  }

  return new Response("ok", { status: 200 });
});

interface StripeEvent {
  type: string;
  data: {
    object: {
      client_reference_id?: string | null;
      payment_intent?: string;
      amount_total?: number | null;
      currency?: string;
    };
  };
}
