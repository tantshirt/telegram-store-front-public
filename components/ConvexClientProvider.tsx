"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { TonConnectUIProvider } from "@tonconnect/ui-react";
import { useEffect, useState, type ReactNode } from "react";

/**
 * Client providers. Convex powers reactive data; TON Connect powers on-chain checkout.
 * The TON provider is mounted only on the client (it touches window/localStorage), so we
 * defer it past hydration to keep SSR/prerender clean. Convex stays mounted throughout.
 */
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

function manifestUrl(): string {
  if (process.env.NEXT_PUBLIC_TONCONNECT_MANIFEST_URL) return process.env.NEXT_PUBLIC_TONCONNECT_MANIFEST_URL;
  if (typeof window !== "undefined") return `${window.location.origin}/tonconnect-manifest.json`;
  return "";
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const withConvex = convex ? <ConvexProvider client={convex}>{children}</ConvexProvider> : <>{children}</>;
  if (!mounted) return withConvex;

  return convex ? (
    <ConvexProvider client={convex}>
      <TonConnectUIProvider manifestUrl={manifestUrl()}>{children}</TonConnectUIProvider>
    </ConvexProvider>
  ) : (
    <TonConnectUIProvider manifestUrl={manifestUrl()}>{children}</TonConnectUIProvider>
  );
}
