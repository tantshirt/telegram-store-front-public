"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { formatPrice } from "../ProductCard";

type Range = "today" | "7d" | "30d";
const RANGES: { key: Range; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
];

/**
 * Owner analytics — order-derived only (no funnel telemetry), per currency, and
 * refund-aware throughout. Big honest numbers over chart junk: earnings with a
 * delta + one sparkline, a top-products table, and a customer-behaviour strip.
 * Stars (⭐ XTR) and TON are always shown in separate lanes — never summed.
 */
export function OwnerAnalytics({ token }: { token: string }) {
  const [range, setRange] = useState<Range>("7d");
  const earnings = useQuery(api.analytics.earnings, { token, range });
  const products = useQuery(api.analytics.productPerformance, { token, range });
  const customers = useQuery(api.analytics.customerBehavior, { token, range });

  return (
    <div className="flex flex-col gap-[var(--spacing-xl)]">
      {/* Range toggle */}
      <div className="flex gap-[var(--spacing-2xs)] self-start rounded-[var(--radius-full)] border border-[color:var(--border)] bg-[color:var(--surface)] p-[var(--spacing-2xs)]">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={[
              "rounded-[var(--radius-full)] px-[var(--spacing-md)] py-[var(--spacing-2xs)] text-[length:var(--text-sm)] font-semibold transition",
              range === r.key
                ? "bg-[color:var(--accent-soft)] text-[color:var(--accent)]"
                : "text-[color:var(--muted)] hover:text-[color:var(--ink)]",
            ].join(" ")}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Earnings */}
      <Section title="Earnings">
        {earnings === undefined ? (
          <SkeletonRow />
        ) : earnings.currencies.length === 0 ? (
          <Empty>No paid orders in this window.</Empty>
        ) : (
          <div className="grid grid-cols-1 gap-[var(--spacing-sm)] sm:grid-cols-2">
            {earnings.currencies.map((c) => (
              <EarningsCard key={c.currency} {...c} />
            ))}
          </div>
        )}
      </Section>

      {/* Product performance */}
      <Section title="Product performance">
        {products === undefined ? (
          <SkeletonRow />
        ) : products.top.length === 0 ? (
          <Empty>Nothing sold in this window.</Empty>
        ) : (
          <>
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)]">
              <table className="w-full text-[length:var(--text-sm)]">
                <thead>
                  <tr className="border-b border-[color:var(--border)] bg-[color:var(--surface-2)] text-[length:var(--text-2xs)] uppercase tracking-wide text-[color:var(--faint)]">
                    <th className="px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-left font-semibold">Product</th>
                    <th className="px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-right font-semibold">Units</th>
                    <th className="px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-right font-semibold">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {products.top.map((p) => (
                    <tr key={p.productId} className="border-b border-[color:var(--border)] last:border-0">
                      <td className="px-[var(--spacing-sm)] py-[var(--spacing-xs)]">
                        <div className="flex items-center gap-[var(--spacing-xs)]">
                          <Thumb url={p.coverUrl} name={p.name} />
                          <span className="font-semibold">{p.name}</span>
                        </div>
                      </td>
                      <td className="tnum px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-right">{p.units}</td>
                      <td className="tnum px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-right font-semibold">
                        {formatPrice({ price: p.revenue, currency: p.currency })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {products.deadStock.length > 0 && (
              <p className="mt-[var(--spacing-sm)] text-[length:var(--text-xs)] text-[color:var(--muted)]">
                <span className="font-semibold text-[color:var(--warning)]">{products.deadStock.length}</span> active{" "}
                product{products.deadStock.length === 1 ? "" : "s"} with no sales this window
                {": "}
                {products.deadStock.slice(0, 4).map((d) => d.name).join(", ")}
                {products.deadStock.length > 4 ? "…" : ""}
              </p>
            )}
          </>
        )}
      </Section>

      {/* Customer behaviour */}
      <Section title="Customers">
        {customers === undefined ? (
          <SkeletonRow />
        ) : (
          <div className="flex flex-col gap-[var(--spacing-md)]">
            <div className="grid grid-cols-2 gap-[var(--spacing-sm)] lg:grid-cols-4">
              <MiniStat label="New" value={String(customers.newCustomers)} />
              <MiniStat label="Returning" value={String(customers.returningCustomers)} />
              <MiniStat label="Repeat rate" value={`${Math.round(customers.repeatRate * 100)}%`} />
              <MiniStat
                label="Avg order"
                value={
                  customers.avgOrderValue.length === 0
                    ? "—"
                    : customers.avgOrderValue
                        .map((a) => formatPrice({ price: Math.round(a.value), currency: a.currency }))
                        .join(" · ")
                }
              />
            </div>

            {customers.topCustomers.length > 0 && (
              <div>
                <h3 className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
                  Top customers
                </h3>
                <ul className="mt-[var(--spacing-xs)] flex flex-col gap-[var(--spacing-2xs)]">
                  {customers.topCustomers.map((c, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between text-[length:var(--text-sm)]"
                    >
                      <span className="font-semibold">{c.label}</span>
                      <span className="flex items-center gap-[var(--spacing-sm)] text-[color:var(--muted)]">
                        <span className="tnum text-[length:var(--text-2xs)] text-[color:var(--faint)]">
                          {c.orders} order{c.orders === 1 ? "" : "s"}
                        </span>
                        <span className="tnum font-semibold text-[color:var(--ink)]">
                          {c.spend
                            .map((s) => formatPrice({ price: s.amount, currency: s.currency }))
                            .join(" · ")}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}

function EarningsCard({
  currency,
  earnings,
  refunded,
  orderCount,
  prevEarnings,
  series,
}: {
  currency: string;
  earnings: number;
  refunded: number;
  orderCount: number;
  prevEarnings: number;
  series: number[];
}) {
  const delta = prevEarnings > 0 ? (earnings - prevEarnings) / prevEarnings : null;
  const up = delta !== null && delta >= 0;
  return (
    <div className="card p-[var(--spacing-md)]">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
            Earnings
          </div>
          <div className="tnum mt-1 text-[length:var(--text-2xl)] font-extrabold tracking-[-0.02em]">
            {formatPrice({ price: earnings, currency })}
          </div>
          <div className="mt-1 flex items-center gap-[var(--spacing-xs)] text-[length:var(--text-2xs)]">
            {delta !== null && (
              <span
                className="font-semibold"
                style={{ color: up ? "var(--success)" : "var(--danger)" }}
              >
                {up ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))}%
              </span>
            )}
            <span className="text-[color:var(--faint)]">
              {orderCount} order{orderCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <Sparkline values={series} />
      </div>
      {refunded > 0 && (
        <div className="mt-[var(--spacing-sm)] border-t border-[color:var(--border)] pt-[var(--spacing-xs)] text-[length:var(--text-2xs)] text-[color:var(--muted)]">
          {formatPrice({ price: refunded, currency })} refunded
        </div>
      )}
    </div>
  );
}

/** Dependency-free sparkline — one inline SVG path, no charting library. */
function Sparkline({ values, width = 96, height = 36 }: { values: number[]; width?: number; height?: number }) {
  const max = Math.max(...values, 1);
  const n = values.length;
  if (n < 2) return <div style={{ width, height }} aria-hidden />;
  const dx = width / (n - 1);
  const y = (v: number) => height - 2 - (v / max) * (height - 4);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${(i * dx).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
      <path d={area} fill="var(--accent-soft)" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-[var(--spacing-sm)] text-[length:var(--text-sm)] font-extrabold tracking-[-0.01em]">{title}</h2>
      {children}
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-[var(--spacing-md)]">
      <div className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">{label}</div>
      <div className="tnum mt-1 text-[length:var(--text-xl)] font-extrabold tracking-[-0.02em]">{value}</div>
    </div>
  );
}

function Thumb({ url, name }: { url: string | null; name: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="h-7 w-7 shrink-0 rounded-[var(--radius-sm)] object-cover" />;
  }
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[color:var(--surface-2)] text-[length:var(--text-2xs)] font-bold text-[color:var(--faint)]">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function SkeletonRow() {
  return (
    <div className="grid grid-cols-1 gap-[var(--spacing-sm)] sm:grid-cols-2">
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="skeleton h-[96px] rounded-[var(--radius-lg)] border border-[color:var(--border)]" />
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[length:var(--text-sm)] text-[color:var(--muted)]">{children}</p>;
}
