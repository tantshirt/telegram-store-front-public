import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PostHog proxy (optional analytics) — only active if NEXT_PUBLIC_POSTHOG_HOST is set.
  // Rewrites dodge ad-blockers; safe no-op when analytics is not configured.
  async rewrites() {
    const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
    if (!posthogHost) return [];
    return [
      { source: "/ingest/static/:path*", destination: `${posthogHost}/static/:path*` },
      { source: "/ingest/:path*", destination: `${posthogHost}/:path*` },
    ];
  },
};

export default nextConfig;
