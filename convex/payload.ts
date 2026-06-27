/**
 * Compact signed invoice payload (FR-8). Telegram limits the invoice payload to
 * 1–128 bytes, so we keep it small: `${orderId}.${nonce}.${sig}` where `sig` is a
 * truncated HMAC over `${orderId}.${nonce}`. The signature binds the payload to our
 * server; the order's stored nonce is also checked on fulfillment. This is one layer
 * of defense — the webhook is additionally secret-token authenticated (NFR-10), and
 * fulfillment is idempotent + snapshot-checked (FR-10).
 */

const SIG_HEX_LEN = 32; // 128-bit truncated HMAC integrity tag (fits Telegram's 128-byte payload cap)

export async function signPayload(orderId: string, nonce: string, secret: string): Promise<string> {
  const base = `${orderId}.${nonce}`;
  const sig = await hmacHex(secret, base, SIG_HEX_LEN);
  return `${base}.${sig}`;
}

export async function verifyPayload(
  token: string,
  secret: string,
): Promise<{ orderId: string; nonce: string } | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [orderId, nonce, sig] = parts;
  const expected = await hmacHex(secret, `${orderId}.${nonce}`, SIG_HEX_LEN);
  if (!timingSafeEqual(expected, sig)) return null;
  return { orderId, nonce };
}

async function hmacHex(secret: string, message: string, hexLen: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(enc.encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, toArrayBuffer(enc.encode(message))));
  let hex = "";
  for (const b of sig) hex += b.toString(16).padStart(2, "0");
  return hex.slice(0, hexLen);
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
