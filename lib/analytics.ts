/**
 * Lightweight commerce telemetry (FR-20). No SDK dependency: when a PostHog key +
 * host are configured it fires events directly to PostHog's capture endpoint;
 * otherwise it no-ops (graceful degradation). Sentry wiring (@sentry/nextjs) is a
 * documented setup step gated on SENTRY_DSN — `reportError` is the seam for it.
 *
 * Core event set: product_viewed, add_to_cart, checkout_started, order_paid.
 */

function distinctId(): string {
  if (typeof window === "undefined") return "server";
  const user = window.Telegram?.WebApp?.initDataUnsafe as { user?: { id?: number } } | undefined;
  return user?.user?.id ? String(user.user.id) : "anon";
}

export function track(event: string, properties: Record<string, unknown> = {}): void {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!key || !host || typeof window === "undefined") return;

  // Fire-and-forget; never block or throw on a telemetry failure.
  fetch(`${host.replace(/\/$/, "")}/capture/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      api_key: key,
      event,
      distinct_id: distinctId(),
      properties: { ...properties, source: "telegram-store-front" },
    }),
    keepalive: true,
  }).catch(() => {});
}

export function reportError(error: unknown, context?: Record<string, unknown>): void {
  // Always log; a configured Sentry (SENTRY_DSN) would also capture here.
  // eslint-disable-next-line no-console
  console.error("[tsf]", error, context ?? {});
}
