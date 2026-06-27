"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { formatPrice } from "../ProductCard";

/**
 * Owner home (page 4.2) — the at-a-glance an operator opens the app to check:
 * recent revenue, what needs action (payments awaiting, orders to ship, low stock,
 * unmatched on-chain funds), and a thin activity feed. Tapping a stat jumps to it.
 */
export function OwnerHome({ token, onGoto }: { token: string; onGoto: (tab: "catalog" | "fulfillment" | "orders" | "activity" | "settings") => void }) {
  const o = useQuery(api.owner.overview, { token });

  if (o === undefined) {
    return (
      <div className="grid grid-cols-2 gap-[var(--spacing-sm)] lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-[92px] rounded-[var(--radius-lg)] border border-[color:var(--border)]" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-lg)]">
      {!o.tonWalletSet && (
        <button
          onClick={() => onGoto("settings")}
          className="flex items-center justify-between rounded-[var(--radius-lg)] border border-[color:var(--warning)] bg-[color:var(--warning-soft)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-left"
        >
          <span className="text-[length:var(--text-sm)] font-semibold text-[color:var(--ink)]">
            Add your TON wallet to start taking on-chain payments →
          </span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-[var(--spacing-sm)] lg:grid-cols-4">
        <Stat label="Revenue · 24h" value={formatPrice({ price: o.revenue24h, currency: o.currency })} emphasis />
        <Stat label="Awaiting payment" value={String(o.awaiting)} tone={o.awaiting ? "warn" : undefined} onClick={() => onGoto("orders")} />
        <Stat label="To ship" value={String(o.toShip)} tone={o.toShip ? "go" : undefined} onClick={() => onGoto("fulfillment")} />
        <Stat label="Low stock" value={String(o.lowStock)} tone={o.lowStock ? "warn" : undefined} onClick={() => onGoto("catalog")} />
      </div>

      {o.unmatched > 0 && (
        <button
          onClick={() => onGoto("activity")}
          className="flex items-center justify-between rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-left shadow-[var(--shadow-soft)]"
        >
          <span className="text-[length:var(--text-sm)] font-semibold">
            {o.unmatched} unmatched TON payment{o.unmatched === 1 ? "" : "s"}
          </span>
          <span className="text-[length:var(--text-xs)] text-[color:var(--muted)]">Review →</span>
        </button>
      )}

      <div>
        <div className="flex items-center gap-[var(--spacing-md)] text-[length:var(--text-xs)] text-[color:var(--muted)]">
          <span><span className="font-bold text-[color:var(--ink)]">{o.liveProducts}</span> live products</span>
          <span><span className="font-bold text-[color:var(--ink)]">{o.totalOrders}</span> orders all-time</span>
        </div>
      </div>

      <div>
        <h2 className="text-[length:var(--text-sm)] font-extrabold tracking-[-0.01em]">Recent activity</h2>
        {o.recent.length === 0 ? (
          <p className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--muted)]">Nothing yet.</p>
        ) : (
          <ul className="mt-[var(--spacing-sm)] flex flex-col gap-[var(--spacing-2xs)]">
            {o.recent.map((a, i) => (
              <li key={i} className="flex items-center justify-between text-[length:var(--text-sm)]">
                <span><span className="font-semibold">{a.action}</span> <span className="text-[color:var(--faint)]">{a.entity}</span></span>
                <span className="tnum text-[length:var(--text-2xs)] text-[color:var(--faint)]">{ago(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
  emphasis,
  onClick,
}: {
  label: string;
  value: string;
  tone?: "go" | "warn";
  emphasis?: boolean;
  onClick?: () => void;
}) {
  const color = tone === "go" ? "var(--success)" : tone === "warn" ? "var(--warning)" : "var(--ink)";
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={[
        "card p-[var(--spacing-md)] text-left",
        onClick ? "transition active:scale-[0.98]" : "",
      ].join(" ")}
    >
      <div className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">{label}</div>
      <div
        className={`tnum mt-1 font-extrabold tracking-[-0.02em] ${emphasis ? "text-[length:var(--text-2xl)]" : "text-[length:var(--text-xl)]"}`}
        style={{ color }}
      >
        {value}
      </div>
    </Comp>
  );
}

function ago(at: number): string {
  const s = Math.floor((Date.now() - at) / 1000);
  if (s < 60) return "now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
