/**
 * Stripe client (A8 for the Card rail). Plain helpers used by actions/httpActions.
 * Card data never touches this server — we only create hosted Checkout Sessions,
 * verify webhook signatures (NFR-10), and issue refunds. Set in the Convex env:
 *   bunx convex env set STRIPE_SECRET_KEY <sk_...>
 *   bunx convex env set STRIPE_WEBHOOK_SECRET <whsec_...>
 */

function secretKey(): string {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new Error("STRIPE_SECRET_KEY not set in the Convex environment.");
  return k;
}

async function stripePost<T>(path: string, form: Record<string, string>): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(form).toString(),
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${path} failed: ${data.error?.message ?? res.status}`);
  return data;
}

/** Create a hosted Checkout Session for one aggregated order line. Returns the redirect URL. */
export async function createCheckoutSession(args: {
  amountCents: number;
  currency: string;
  clientReference: string; // our signed payload
  successUrl: string;
  cancelUrl: string;
  description: string;
}): Promise<{ id: string; url: string }> {
  return stripePost("checkout/sessions", {
    mode: "payment",
    success_url: args.successUrl,
    cancel_url: args.cancelUrl,
    client_reference_id: args.clientReference,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": args.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(args.amountCents),
    "line_items[0][price_data][product_data][name]": args.description,
  });
}

export async function refundPaymentIntent(paymentIntentId: string): Promise<{ id: string }> {
  return stripePost("refunds", { payment_intent: paymentIntentId });
}

/**
 * Verify a Stripe webhook signature (NFR-10). Header format: `t=<ts>,v1=<sig>`.
 * signed_payload = `${t}.${rawBody}`; expected = HMAC-SHA256(secret, signed_payload).
 */
export async function verifyWebhookSignature(
  rawBody: string,
  sigHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!sigHeader) return false;
  const parts = Object.fromEntries(
    sigHeader.split(",").map((kv) => {
      const [k, ...rest] = kv.split("=");
      return [k.trim(), rest.join("=")];
    }),
  );
  const t = parts["t"];
  const v1 = parts["v1"];
  if (!t || !v1) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(enc.encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, toArrayBuffer(enc.encode(`${t}.${rawBody}`))));
  let hex = "";
  for (const b of sig) hex += b.toString(16).padStart(2, "0");
  return timingSafeEqual(hex, v1);
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(u8.byteLength);
  new Uint8Array(out).set(u8);
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
