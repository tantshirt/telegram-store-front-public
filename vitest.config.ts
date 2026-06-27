import { defineConfig } from "vitest/config";

/**
 * Convex function tests run in the edge-runtime environment (matches Convex's
 * default runtime). `convex-test` is inlined so its source is transformed.
 */
export default defineConfig({
  test: {
    environment: "edge-runtime",
    include: ["convex/**/*.test.ts"],
    server: { deps: { inline: ["convex-test"] } },
  },
});
