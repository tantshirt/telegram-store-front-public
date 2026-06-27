"use client";

import { useState } from "react";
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

  return (
    <section className="py-[var(--spacing-md)]">
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap gap-[var(--spacing-md)]">
          {TABS.map((tb) => (
            <Tab key={tb.key} active={tab === tb.key} onClick={() => setTab(tb.key)}>
              {tb.label}
            </Tab>
          ))}
        </div>
        <button onClick={onSignOut} className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)] underline">
          Sign out
        </button>
      </div>

      {tab === "catalog" && <OwnerCatalog token={token} />}
      {tab === "fulfillment" && <OwnerFulfillment token={token} />}
      {tab === "orders" && <OwnerOrders token={token} />}
      {tab === "activity" && <OwnerActivity token={token} />}
    </section>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={[
        "text-[length:var(--text-md)] font-medium",
        active ? "" : "text-[color:var(--tg-hint)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
