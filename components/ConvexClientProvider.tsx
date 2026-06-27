"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";

/**
 * Convex client provider. Wraps the app so any component can use `useQuery`/`useMutation`
 * reactively. URL comes from NEXT_PUBLIC_CONVEX_URL (set by `bunx convex dev`).
 */
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convex) {
    // Fail-soft in dev if the URL isn't set yet — render children unprovided so
    // the page still mounts and the missing-env is obvious.
    return <>{children}</>;
  }
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
