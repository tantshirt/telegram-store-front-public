/**
 * Fail-fast environment validation for the NEXT app (FR-21, NFR-7).
 *
 * The frontend only needs the two public Convex URLs (auto-written to .env.local by
 * `bunx convex dev`). Bot/payment/media SECRETS live in the CONVEX environment
 * (set via `bunx convex env set …`) — the browser never sees them — so they are not
 * validated here.
 */

type EnvSpec = { key: string; required: boolean; hint: string };

const SPEC: EnvSpec[] = [
  { key: "NEXT_PUBLIC_CONVEX_URL", required: true, hint: "Convex client URL — auto-set by `bunx convex dev`." },
  {
    key: "NEXT_PUBLIC_CONVEX_SITE_URL",
    required: true,
    hint: "Convex HTTP-actions (.site) URL — auto-set by `bunx convex dev`.",
  },
  { key: "NEXT_PUBLIC_POSTHOG_KEY", required: false, hint: "Client analytics (optional)." },
  { key: "NEXT_PUBLIC_POSTHOG_HOST", required: false, hint: "PostHog host (optional)." },
];

let validated = false;

export function assertEnv(): void {
  if (validated) return;
  const missing = SPEC.filter((s) => s.required && !process.env[s.key]);
  if (missing.length > 0) {
    const lines = missing.map((s) => `  - ${s.key}: ${s.hint}`).join("\n");
    throw new Error(
      `\n[telegram-store-front] Missing required environment variables:\n${lines}\n` +
        `\nRun \`bunx convex dev\` (it writes the NEXT_PUBLIC_CONVEX_* URLs to .env.local), then restart.\n`,
    );
  }
  validated = true;
}

export const env = {
  has: (key: string) => Boolean(process.env[key]),
};
