"use client";

import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

/** Recent orders + owner-initiated refund (pages 4.2 / 4.5, FR-17). */
export function OwnerOrders({ token }: { token: string }) {
  const orders = useQuery(api.owner.recentOrders, { token });
  const refund = useAction(api.refunds.refundOrder);
  const [pending, setPending] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function doRefund(orderId: string) {
    setError(null);
    setPending(orderId);
    try {
      await refund({ token, orderId: orderId as Id<"orders"> });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refund failed.");
    } finally {
      setPending(null);
      setConfirm(null);
    }
  }

  if (orders === undefined) return <p className="mt-[var(--spacing-lg)] text-[color:var(--tg-hint)]">Loading…</p>;

  return (
    <div className="mt-[var(--spacing-lg)]">
      <h2 className="text-[length:var(--text-lg)] font-semibold">Orders</h2>
      {orders.length === 0 ? (
        <p className="mt-[var(--spacing-2xl)] text-center text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          No orders yet.
        </p>
      ) : (
        <ul className="mt-[var(--spacing-sm)] divide-y divide-[color:var(--tg-secondary-bg)]">
          {orders.map((o) => {
            const refundable = o.status === "paid" || o.status === "shipped" || o.status === "completed";
            return (
              <li key={o._id} className="py-[var(--spacing-md)]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[length:var(--text-md)] font-medium">#{o.orderNumber ?? "—"}</div>
                    <div className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
                      {o.rail} · {o.status} · {o.currency === "XTR" ? `⭐ ${o.total}` : `${o.total} ${o.currency}`}
                      {o.rail === "stars" ? " (net of fee shown to you)" : ""}
                    </div>
                  </div>
                  {refundable &&
                    (confirm === o._id ? (
                      <div className="flex gap-[var(--spacing-xs)]">
                        <button
                          disabled={pending === o._id}
                          onClick={() => doRefund(o._id)}
                          className="rounded-[var(--radius-md)] px-[var(--spacing-sm)] py-[var(--spacing-3xs)] text-[length:var(--text-sm)] text-[color:var(--color-error)]"
                        >
                          {pending === o._id ? "…" : "Confirm"}
                        </button>
                        <button onClick={() => setConfirm(null)} className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirm(o._id)}
                        className="rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] py-[var(--spacing-3xs)] text-[length:var(--text-sm)]"
                      >
                        Refund
                      </button>
                    ))}
                  {o.status === "refunded" && (
                    <span className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">refunded</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--color-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
