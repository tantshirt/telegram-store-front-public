/**
 * Telegram Mini App `initData` validation (FR-1, NFR-3).
 *
 * Implements Telegram's official HMAC scheme with the Web Crypto API so it runs
 * in Convex's default runtime (no `node:crypto`, no extra dependency):
 *
 *   secret_key   = HMAC_SHA256(key="WebAppData", message=bot_token)
 *   expected_hash = HMAC_SHA256(key=secret_key, message=data_check_string)
 *
 * `data_check_string` is the initData fields (except `hash`) as `key=value`,
 * sorted by key, joined by "\n".
 *
 * We never trust `initDataUnsafe` — only the server-validated payload here.
 */

export interface TmaUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
}

export interface ValidatedInitData {
  user?: TmaUser;
  authDate: number; // unix seconds
  queryId?: string;
  raw: string;
}

export class InitDataError extends Error {}

const MAX_FUTURE_SKEW_S = 5 * 60;

export async function validateInitData(
  initDataRaw: string,
  botToken: string,
  maxAgeSeconds: number,
  nowMs: number,
): Promise<ValidatedInitData> {
  const params = new URLSearchParams(initDataRaw);

  const hash = params.get("hash");
  if (!hash) throw new InitDataError("missing hash");
  params.delete("hash");

  // data_check_string: sorted "key=value" joined by newline.
  const dataCheckString = [...params.entries()]
    .map(([k, v]) => [k, v] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const enc = new TextEncoder();
  const secretKey = await hmacSha256(enc.encode("WebAppData"), enc.encode(botToken));
  const expected = await hmacSha256(secretKey, enc.encode(dataCheckString));
  const expectedHex = toHex(expected);

  if (!timingSafeEqualHex(expectedHex, hash)) {
    throw new InitDataError("bad signature");
  }

  const authDate = Number(params.get("auth_date") ?? "0");
  if (!authDate) throw new InitDataError("missing auth_date");
  if (authDate * 1000 - nowMs > MAX_FUTURE_SKEW_S * 1000) {
    throw new InitDataError("future auth_date");
  }
  if (nowMs - authDate * 1000 > maxAgeSeconds * 1000) {
    throw new InitDataError("stale auth_date");
  }

  let user: TmaUser | undefined;
  const userRaw = params.get("user");
  if (userRaw) {
    try {
      user = JSON.parse(userRaw) as TmaUser;
    } catch {
      throw new InitDataError("unparseable user");
    }
  }

  return {
    user,
    authDate,
    queryId: params.get("query_id") ?? undefined,
    raw: initDataRaw,
  };
}

async function hmacSha256(keyBytes: Uint8Array, msgBytes: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, toArrayBuffer(msgBytes));
  return new Uint8Array(sig);
}

/** Copy into a fresh, plain ArrayBuffer — unambiguously a BufferSource for Web Crypto. */
function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(u8.byteLength);
  new Uint8Array(out).set(u8);
  return out;
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Constant-time-ish hex comparison (avoids early-exit timing leaks). */
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
