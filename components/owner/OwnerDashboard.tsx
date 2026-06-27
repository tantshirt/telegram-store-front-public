"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { OwnerCatalog } from "./OwnerCatalog";
import { OwnerFulfillment } from "./OwnerFulfillment";
import { OwnerOrders } from "./OwnerOrders";
import { OwnerActivity } from "./OwnerActivity";

type TabKey = "catalog" | "fulfillment" | "orders" | "activity";
const TABS: { key: TabKey; label: string }[] = [
  { key: "catalog", label: "Catalog" },
  { key: "fulfillment", label: "Fulfillment" },
  { key: "orders", label: "Orders" },
  { key: "activity", label: "Activity" },
];

/** Owner dashboard shell — tabs over catalog (5.1), fulfillment (4.3/4.4), orders+refund (4.5), activity (4.6). */
export function OwnerDashboard({ token, onSignOut }: { token: string; onSignOut: () => void }) {
  const [tab, setTab] = useState<TabKey>("catalog");
  const shop = useQuery(api.products.shopInfo, {});

  return (
    <section className="pt-[var(--spacing-md)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-[var(--spacing-sm)]">
          <span
            aria-hidden
            className="grid h-10 w-10 place-items-center rounded-[var(--radius-md)] bg-[image:linear-gradient(140deg,var(--accent),var(--accent-strong))] text-[length:var(--text-lg)] font-extrabold text-[color:var(--accent-ink)] shadow-[0_8px_20px_-10px_var(--accent-glow)]"
          >
            {(shop?.name ?? "S").charAt(0).toUpperCase()}
          </span>
          <div>
            <div className="text-[length:var(--text-lg)] font-extrabold leading-tight tracking-[-0.02em]">
              {shop?.name ?? "Dashboard"}
            </div>
            <div className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
              Owner console
            </div>
          </div>
        </div>
        <button
          onClick={onSignOut}
          className="rounded-[var(--radius-full)] border border-[color:var(--border)] px-[var(--spacing-sm)] py-[var(--spacing-2xs)] text-[length:var(--text-xs)] font-semibold text-[color:var(--muted)] active:bg-[color:var(--surface-2)]"
        >
          Sign out
        </button>
      </div>

      <div className="mt-[var(--spacing-md)] flex gap-1 overflow-x-auto rounded-[var(--radius-full)] border border-[color:var(--border)] bg-[color:var(--surface)] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            className={[
              "shrink-0 rounded-[var(--radius-full)] px-[var(--spacing-md)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold transition",
              tab === tb.key
                ? "bg-[color:var(--accent)] text-[color:var(--accent-ink)] shadow-[0_8px_18px_-12px_var(--accent-glow)]"
                : "text-[color:var(--muted)] active:text-[color:var(--ink)]",
            ].join(" ")}
          >
            {tb.label}
          </button>
        ))}
      </div>

      <div className="pb-[var(--spacing-3xl)]">
        {tab === "catalog" && <OwnerCatalog token={token} />}
        {tab === "fulfillment" && <OwnerFulfillment token={token} />}
        {tab === "orders" && <OwnerOrders token={token} />}
        {tab === "activity" && <OwnerActivity token={token} />}
      </div>
    </section>
  );
}
