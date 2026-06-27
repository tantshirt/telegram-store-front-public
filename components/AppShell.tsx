"use client";

import { useEffect, type ReactNode } from "react";
import { applyTelegramTheme, getWebApp } from "@/lib/tma";

/**
 * AppShell — root Mini App frame (component [[appshell]] in the design system).
 *
 * Responsibilities (Slice 0):
 *  - Tell Telegram the app is ready + expand to full height
 *  - Apply Telegram themeParams (light/dark) onto our CSS variables (NFR-6)
 *  - Re-theme live when the user switches Telegram theme
 *  - Apply safe-area insets on top of page padding
 *
 * Slice 1 adds: initData session bootstrap + ConvexClientProvider wrapping.
 */
export function AppShell({ children }: { children: ReactNode }) {
  useEffect(() => {
    const wa = getWebApp();
    if (wa) {
      wa.ready();
      wa.expand();
      applyTelegramTheme();
      wa.onEvent("themeChanged", applyTelegramTheme);
    }
  }, []);

  return (
    <div className="safe-top safe-bottom min-h-dvh">
      <main className="mx-auto w-full max-w-screen-sm px-[var(--spacing-md)]">{children}</main>
    </div>
  );
}
