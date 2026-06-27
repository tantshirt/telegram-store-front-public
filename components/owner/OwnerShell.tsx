"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { OwnerHome } from "./OwnerHome";
import { OwnerCatalog } from "./OwnerCatalog";
import { OwnerAnalytics } from "./OwnerAnalytics";
import { OwnerFulfillment } from "./OwnerFulfillment";
import { OwnerOrders } from "./OwnerOrders";
import { OwnerActivity } from "./OwnerActivity";
import { OwnerSettings } from "./OwnerSettings";

type TabKey = "home" | "catalog" | "analytics" | "fulfillment" | "orders" | "activity" | "settings";

const NAV: { key: TabKey; label: string; hint: string; icon: ReactNode }[] = [
  { key: "home", label: "Home", hint: "Today at a glance", icon: <IconHome /> },
  { key: "catalog", label: "Catalog", hint: "Products, stock & photos", icon: <IconTag /> },
  { key: "analytics", label: "Analytics", hint: "Earnings & performance", icon: <IconChart /> },
  { key: "fulfillment", label: "Fulfillment", hint: "Ship paid orders", icon: <IconTruck /> },
  { key: "orders", label: "Orders", hint: "History & refunds", icon: <IconReceipt /> },
  { key: "activity", label: "Activity", hint: "Audit & outbox", icon: <IconPulse /> },
];

/**
 * Desktop-first owner console shell. A persistent left sidebar on lg+ screens,
 * collapsing to a bottom tab bar on mobile (one NAV source of truth). The content
 * canvas is full-bleed (AppShell lifts the buyer width cap for /owner) but each
 * section constrains its own readable measure.
 */
export function OwnerShell({ token, onSignOut }: { token: string; onSignOut: () => void }) {
  const [tab, setTab] = useState<TabKey>("home");
  const shop = useQuery(api.products.shopInfo, {});
  const active = tab === "settings" ? { label: "Settings", hint: "Shop configuration" } : NAV.find((n) => n.key === tab)!;

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar — desktop */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-[color:var(--border)] bg-[color:var(--bg-elev)] px-[var(--spacing-md)] py-[var(--spacing-lg)] lg:flex">
        <ShopIdentity name={shop?.name} />
        <nav className="mt-[var(--spacing-xl)] flex flex-col gap-1">
          {NAV.map((n) => (
            <button
              key={n.key}
              onClick={() => setTab(n.key)}
              className={[
                "flex items-center gap-[var(--spacing-sm)] rounded-[var(--radius-md)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-left transition",
                tab === n.key
                  ? "bg-[color:var(--accent-soft)] text-[color:var(--accent)]"
                  : "text-[color:var(--muted)] hover:bg-[color:var(--surface-2)] hover:text-[color:var(--ink)]",
              ].join(" ")}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center">{n.icon}</span>
              <span>
                <span className="block text-[length:var(--text-sm)] font-semibold">{n.label}</span>
                <span className="block text-[length:var(--text-2xs)] text-[color:var(--faint)]">{n.hint}</span>
              </span>
            </button>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1">
          <button
            onClick={() => setTab("settings")}
            className={[
              "flex items-center gap-[var(--spacing-xs)] rounded-[var(--radius-md)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold transition",
              tab === "settings"
                ? "bg-[color:var(--accent-soft)] text-[color:var(--accent)]"
                : "text-[color:var(--muted)] hover:bg-[color:var(--surface-2)] hover:text-[color:var(--ink)]",
            ].join(" ")}
          >
            <IconGear /> Settings
          </button>
          <button
            onClick={onSignOut}
            className="flex items-center gap-[var(--spacing-xs)] rounded-[var(--radius-md)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold text-[color:var(--muted)] transition hover:bg-[color:var(--surface-2)] hover:text-[color:var(--ink)]"
          >
            <IconSignOut /> Sign out
          </button>
        </div>
      </aside>

      {/* Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="glass sticky top-0 z-20 flex h-16 items-center justify-between px-[var(--spacing-md)] safe-top lg:px-[var(--spacing-xl)]">
          <div>
            <h1 className="text-[length:var(--text-xl)] font-extrabold tracking-[-0.02em]">{active.label}</h1>
            <p className="hidden text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)] sm:block">
              {active.hint}
            </p>
          </div>
          {/* Mobile shows shop identity + sign out here (sidebar is hidden) */}
          <div className="flex items-center gap-[var(--spacing-xs)] lg:hidden">
            <button
              onClick={() => setTab("settings")}
              aria-label="Settings"
              className="grid h-9 w-9 place-items-center rounded-[var(--radius-full)] border border-[color:var(--border)] text-[color:var(--muted)] active:bg-[color:var(--surface-2)]"
            >
              <IconGear />
            </button>
            <button
              onClick={onSignOut}
              aria-label="Sign out"
              className="grid h-9 w-9 place-items-center rounded-[var(--radius-full)] border border-[color:var(--border)] text-[color:var(--muted)] active:bg-[color:var(--surface-2)]"
            >
              <IconSignOut />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[72rem] flex-1 px-[var(--spacing-md)] pb-[calc(72px+env(safe-area-inset-bottom))] pt-[var(--spacing-md)] lg:px-[var(--spacing-xl)] lg:pb-[var(--spacing-3xl)]">
          {tab === "home" && <OwnerHome token={token} onGoto={setTab} />}
          {tab === "catalog" && <OwnerCatalog token={token} />}
          {tab === "analytics" && <OwnerAnalytics token={token} />}
          {tab === "fulfillment" && <OwnerFulfillment token={token} />}
          {tab === "orders" && <OwnerOrders token={token} />}
          {tab === "activity" && <OwnerActivity token={token} />}
          {tab === "settings" && <OwnerSettings token={token} />}
        </main>
      </div>

      {/* Bottom bar — mobile */}
      <nav className="glass fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-[color:var(--border)] px-[var(--spacing-2xs)] pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map((n) => (
          <button
            key={n.key}
            onClick={() => setTab(n.key)}
            aria-current={tab === n.key}
            className={[
              "flex flex-1 flex-col items-center gap-0.5 py-[var(--spacing-xs)] text-[length:var(--text-3xs)] font-semibold transition",
              tab === n.key ? "text-[color:var(--accent)]" : "text-[color:var(--faint)]",
            ].join(" ")}
          >
            <span className="grid h-6 w-6 place-items-center">{n.icon}</span>
            {n.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function ShopIdentity({ name }: { name?: string }) {
  return (
    <div className="flex items-center gap-[var(--spacing-sm)]">
      <ShopAvatar name={name} size={10} />
      <div>
        <div className="text-[length:var(--text-md)] font-extrabold leading-tight tracking-[-0.02em]">
          {name ?? "Dashboard"}
        </div>
        <div className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
          Owner console
        </div>
      </div>
    </div>
  );
}

function ShopAvatar({ name, size }: { name?: string; size: number }) {
  return (
    <span
      aria-hidden
      style={{ height: `${size * 4}px`, width: `${size * 4}px` }}
      className="grid place-items-center rounded-[var(--radius-md)] bg-[image:linear-gradient(140deg,var(--accent),var(--accent-strong))] text-[length:var(--text-lg)] font-extrabold text-[color:var(--accent-ink)] shadow-[0_8px_20px_-10px_var(--accent-glow)]"
    >
      {(name ?? "S").charAt(0).toUpperCase()}
    </span>
  );
}

/* ── icons ─────────────────────────────────────────────────────────────────── */
function svg(path: ReactNode) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      {path}
    </svg>
  );
}
function IconHome() {
  return svg(
    <path d="M4 11l8-7 8 7M6 10v9h12v-9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />,
  );
}
function IconGear() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
function IconTag() {
  return svg(
    <>
      <path d="M3 7v5l9 9 7-7-9-9H4a1 1 0 0 0-1 1z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="7.5" cy="7.5" r="1.4" fill="currentColor" />
    </>,
  );
}
function IconChart() {
  return svg(
    <>
      <path d="M4 20V4M4 20h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 16v-4M12 16V8M16 16v-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>,
  );
}
function IconTruck() {
  return svg(
    <>
      <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="7" cy="17.5" r="1.6" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="17.5" r="1.6" stroke="currentColor" strokeWidth="1.8" />
    </>,
  );
}
function IconReceipt() {
  return svg(
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 8h6M9 12h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>,
  );
}
function IconPulse() {
  return svg(
    <path d="M3 12h4l2-6 4 12 2-6h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />,
  );
}
function IconSignOut() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M14 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 12h10m0 0-3-3m3 3-3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
