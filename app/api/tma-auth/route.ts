import { NextRequest, NextResponse } from "next/server";

/**
 * Auth proxy (FR-1). The client (lib/tma.ts) POSTs its raw initData here; this
 * route forwards to the Convex httpAction (which holds the bot token), then sets
 * the returned session token as an HttpOnly cookie. Keeps CONVEX_SITE_URL and
 * the session token off the client.
 */

const SESSION_COOKIE = "tsf_session";

// Auth proxy: reads env, calls Convex, sets an HttpOnly cookie — never prerender/cache it.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Convex provisions this as NEXT_PUBLIC_CONVEX_SITE_URL in .env.local on `convex dev`.
  const convexSite =
    process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? process.env.CONVEX_SITE_URL;
  if (!convexSite) {
    return NextResponse.json(
      { error: "Server is missing NEXT_PUBLIC_CONVEX_SITE_URL (the .convex.site URL)." },
      { status: 500 },
    );
  }

  let initDataRaw = "";
  try {
    const body = (await req.json()) as { initDataRaw?: string };
    initDataRaw = body.initDataRaw ?? "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!initDataRaw) {
    return NextResponse.json({ error: "Missing initDataRaw." }, { status: 400 });
  }

  const upstream = await fetch(`${convexSite}/tma/auth`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initDataRaw }),
  });

  const data = (await upstream.json().catch(() => ({}))) as {
    token?: string;
    expiresAt?: number;
    user?: unknown;
    error?: string;
  };

  if (!upstream.ok || !data.token || !data.expiresAt) {
    return NextResponse.json(
      { error: data.error ?? "Authentication failed." },
      { status: upstream.status === 200 ? 502 : upstream.status },
    );
  }

  // Return the session token in the body too (not only the HttpOnly cookie) so the
  // Mini App can carry it to reactive Convex queries like orders.myOrders. This is
  // the buyer mirror of the owner token kept in sessionStorage.
  const res = NextResponse.json({ user: data.user, expiresAt: data.expiresAt, token: data.token });
  res.cookies.set(SESSION_COOKIE, data.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(0, Math.floor((data.expiresAt - Date.now()) / 1000)),
  });
  return res;
}
