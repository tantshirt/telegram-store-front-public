"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { applyTelegramTheme, getWebApp } from "@/lib/tma";
import { useCart } from "@/lib/cart";

/**
 * AppShell — root Mini App frame (component [[appshell]] in the design system).
 *
 *  - ready() + expand() the Telegram WebView
 *  - adopt Telegram's light/dark *signal* (not its colors) onto data-theme (NFR-6)
 *  - paint the page aura + safe-area insets
 *  - render the storefront chrome (brand header + live cart) on buyer routes;
 *    owner routes get a bare frame and bring their own header.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isOwner = pathname?.startsWith("/owner");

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
    <div className="safe-top safe-bottom relative min-h-dvh">
      <div className="app-aura" aria-hidden />
      {!isOwner && <StoreHeader showBack={Boolean(pathname && pathname !== "/")} />}
      {/* Buyer routes stay a centered mobile column; the owner console goes full-bleed
          and owns its own desktop layout (sidebar + wide content) via OwnerShell. */}
      <main
        className={
          isOwner
            ? "relative w-full"
            : "relative mx-auto w-full max-w-screen-sm px-[var(--spacing-md)]"
        }
      >
        {children}
      </main>
    </div>
  );
}

function StoreHeader({ showBack }: { showBack: boolean }) {
  const shop = useQuery(api.products.shopInfo, {});
  const router = useRouter();
  const { count } = useCart();

  return (
    <header className="glass sticky top-0 z-30 safe-top">
      <div className="mx-auto flex h-14 max-w-screen-sm items-center justify-between px-[var(--spacing-md)]">
        <div className="flex items-center gap-[var(--spacing-xs)]">
          {showBack ? (
            <button
              onClick={() => router.back()}
              aria-label="Back"
              className="-ml-1 flex h-9 w-9 items-center justify-center rounded-[var(--radius-full)] text-[color:var(--ink)] active:bg-[color:var(--surface-2)]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M15 18l-6-6 6-6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : (
            <span
              aria-hidden
              className="grid h-8 w-8 place-items-center rounded-[var(--radius-md)] bg-[image:linear-gradient(140deg,var(--accent),var(--accent-strong))] text-[length:var(--text-md)] font-extrabold text-[color:var(--accent-ink)] shadow-[0_8px_20px_-10px_var(--accent-glow)]"
            >
              {(shop?.name ?? "S").charAt(0).toUpperCase()}
            </span>
          )}
          <Link
            href="/"
            className="text-[length:var(--text-md)] font-extrabold tracking-[-0.01em] text-[color:var(--ink)]"
          >
            {shop?.name ?? "Store"}
          </Link>
        </div>

        <div className="flex items-center gap-[var(--spacing-xs)]">
          <Link
            href="/orders"
            aria-label="My orders"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-full)] bg-[color:var(--surface-2)] text-[color:var(--ink)] transition active:scale-95"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M9 8h6M9 12h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </Link>
          <Link
            href="/cart"
            aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}
            className="relative flex h-10 w-10 items-center justify-center rounded-[var(--radius-full)] bg-[color:var(--surface-2)] text-[color:var(--ink)] transition active:scale-95"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M6 7h13l-1.2 8.4a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L6 7zM6 7L5.2 4H3"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="9.5" cy="20" r="1.3" fill="currentColor" />
              <circle cx="16.5" cy="20" r="1.3" fill="currentColor" />
            </svg>
            {count > 0 && (
              <span className="tnum absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-[var(--radius-full)] bg-[color:var(--accent)] px-1 text-[length:var(--text-3xs)] font-bold text-[color:var(--accent-ink)]">
                {count}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
