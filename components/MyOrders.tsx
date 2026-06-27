"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { useBuyerSession } from "@/lib/buyer";
import { orderStatusMeta } from "@/lib/orderStatus";
import { formatPrice } from "./ProductCard";

/**
 * My Orders (page 1.5 — new). The buyer's persistent purchase history + live status,
 * reachable any time from the storefront header. Each row links into the order detail
 * (with tracking). Reactive: a shipment advancing or a TON payment confirming updates
 * the pill here without a refresh.
 */
export function MyOrders() {
  const { token, loading, outsideTelegram } = useBuyerSession();
  const orders = useQuery(api.orders.myOrders, token ? { token } : "skip");

  return (
    <section className="pb-[var(--spacing-3xl)] pt-[var(--spacing-md)]">
      <h1 className="text-[length:var(--text-2xl)] font-extrabold tracking-[-0.02em]">My orders</h1>
      <p className="mt-1 text-[length:var(--text-sm)] text-[color:var(--muted)]">
        Everything you&rsquo;ve bought, with live tracking.
      </p>

      {outsideTelegram ? (
        <Notice>Open the store from your Telegram bot to see your orders.</Notice>
      ) : loading || orders === undefined ? (
        <div className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton h-[84px] rounded-[var(--radius-lg)] border border-[color:var(--border)]" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="card mt-[var(--spacing-lg)] flex flex-col items-center gap-[var(--spacing-xs)] px-[var(--spacing-lg)] py-[var(--spacing-2xl)] text-center">
          <span className="grid h-12 w-12 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface-2)] text-[color:var(--faint)]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          </span>
          <p className="text-[length:var(--text-sm)] font-semibold text-[color:var(--ink)]">No orders yet</p>
          <Link href="/" className="btn-primary mt-[var(--spacing-xs)] flex h-10 items-center px-[var(--spacing-lg)] text-[length:var(--text-sm)]">
            Browse the store
          </Link>
        </div>
      ) : (
        <ul className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
          {orders.map((o) => {
            const meta = orderStatusMeta(o.status);
            return (
              <li key={o._id}>
                <Link
                  href={`/order/${o._id}`}
                  className="card flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-sm)] transition active:scale-[0.99]"
                >
                  <Thumb url={o.thumb} alt={o.title} digital={o.isDigital} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-[var(--spacing-xs)]">
                      <span className="truncate text-[length:var(--text-md)] font-bold text-[color:var(--ink)]">{o.title}</span>
                      {o.itemCount > 1 && (
                        <span className="shrink-0 text-[length:var(--text-xs)] text-[color:var(--muted)]">+{o.itemCount - 1}</span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-[var(--spacing-xs)]">
                      <span className="chip text-[length:var(--text-xs)]" style={{ color: meta.color }}>
                        <span className="chip-dot" />
                        {meta.label}
                      </span>
                      {o.orderNumber !== null && (
                        <span className="tnum text-[length:var(--text-2xs)] text-[color:var(--faint)]">#{o.orderNumber}</span>
                      )}
                    </div>
                  </div>
                  <span className="tnum shrink-0 text-[length:var(--text-md)] font-extrabold text-[color:var(--ink)]">
                    {formatPrice({ price: o.total, currency: o.currency })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Thumb({ url, alt, digital }: { url: string | null; alt: string; digital: boolean }) {
  return (
    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-2)]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="grid h-full w-full place-items-center text-[color:var(--faint)]">
          {digital ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
              <path d="M3 16l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="card mt-[var(--spacing-lg)] px-[var(--spacing-lg)] py-[var(--spacing-2xl)] text-center text-[length:var(--text-sm)] text-[color:var(--muted)]">
      {children}
    </div>
  );
}
