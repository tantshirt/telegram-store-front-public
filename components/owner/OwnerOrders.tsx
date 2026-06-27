"use client";

import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { DetailPlaceholder, SplitList } from "./SplitView";

/** Recent orders + owner-initiated refund (pages 4.2 / 4.5, FR-17). Desktop: list + detail split. */
export function OwnerOrders({ token }: { token: string }) {
  const orders = useQuery(api.owner.recentOrders, { token });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(280px,380px)_1fr] lg:gap-[var(--spacing-xl)]">
      <div className={openId ? "hidden lg:block" : ""}>
        <SplitList
          loading={orders === undefined}
          empty={orders?.length === 0}
          emptyText="No orders yet."
        >
          {orders?.map((o) => (
            <li key={o._id}>
              <button
                onClick={() => setOpenId(o._id)}
                className={[
                  "flex w-full items-center justify-between rounded-[var(--radius-md)] border px-[var(--spacing-sm)] py-[var(--spacing-sm)] text-left transition",
                  openId === o._id
                    ? "border-[color:var(--accent)] bg-[color:var(--accent-soft)]"
                    : "border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--border-strong)]",
                ].join(" ")}
              >
                <span className="min-w-0">
                  <span className="block text-[length:var(--text-md)] font-bold">#{o.orderNumber ?? "—"}</span>
                  <span className="block text-[length:var(--text-xs)] capitalize text-[color:var(--muted)]">
                    {o.rail} · {o.status}
                  </span>
                </span>
                <span className="tnum shrink-0 text-[length:var(--text-sm)] font-semibold">
                  {o.currency === "XTR" ? `⭐ ${o.total}` : `${o.total} ${o.currency}`}
                </span>
              </button>
            </li>
          ))}
        </SplitList>
      </div>

      <div className={!openId ? "hidden lg:block" : ""}>
        {openId ? (
          <OrderDetail token={token} orderId={openId} onClose={() => setOpenId(null)} />
        ) : (
          <DetailPlaceholder text="Select an order to view details." />
        )}
      </div>
    </div>
  );
}

function OrderDetail({ token, orderId, onClose }: { token: string; orderId: string; onClose: () => void }) {
  const order = useQuery(api.fulfillment.ownerOrder, { token, orderId: orderId as Id<"orders"> });
  const refund = useAction(api.refunds.refundOrder);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (order === undefined) return <div className="card p-[var(--spacing-lg)] text-[color:var(--muted)]">Loading…</div>;
  if (order === null) {
    return (
      <div className="card p-[var(--spacing-lg)] text-[color:var(--muted)]">
        Order not found. <button onClick={onClose} className="underline">Back</button>
      </div>
    );
  }

  const refundable = order.status === "paid" || order.status === "shipped" || order.status === "completed";

  async function doRefund() {
    setError(null);
    setPending(true);
    try {
      await refund({ token, orderId: orderId as Id<"orders"> });
      setConfirm(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refund failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="card p-[var(--spacing-md)] lg:p-[var(--spacing-lg)]">
      <button onClick={onClose} className="text-[length:var(--text-sm)] font-semibold text-[color:var(--muted)] active:text-[color:var(--ink)] lg:hidden">
        ← Back
      </button>
      <div className="mt-[var(--spacing-sm)] flex items-start justify-between gap-[var(--spacing-sm)] lg:mt-0">
        <div>
          <h2 className="text-[length:var(--text-xl)] font-extrabold tracking-[-0.01em]">Order #{order.orderNumber ?? "—"}</h2>
          <span className="mt-1 inline-block rounded-[var(--radius-full)] bg-[color:var(--surface-2)] px-2 py-0.5 text-[length:var(--text-xs)] font-semibold capitalize text-[color:var(--muted)]">
            {order.status}
          </span>
        </div>
        <span className="tnum text-[length:var(--text-lg)] font-extrabold">
          {order.currency === "XTR" ? `⭐ ${order.total}` : `${order.total} ${order.currency}`}
        </span>
      </div>

      <ul className="mt-[var(--spacing-md)] flex flex-col gap-[var(--spacing-xs)]">
        {order.lines.map((l, i) => (
          <li key={i} className="flex items-center gap-[var(--spacing-sm)]">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-[color:var(--surface-2)]">
              {l.thumb && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.thumb} alt={l.name} className="h-full w-full object-cover" loading="lazy" />
              )}
            </div>
            <span className="min-w-0 flex-1 truncate text-[length:var(--text-sm)] font-semibold">{l.name}</span>
            <span className="tnum shrink-0 text-[length:var(--text-xs)] text-[color:var(--muted)]">× {l.quantity}</span>
          </li>
        ))}
      </ul>

      {order.address && (
        <div className="mt-[var(--spacing-md)] rounded-[var(--radius-md)] bg-[color:var(--surface-2)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)]">
          {Object.values(order.address as Record<string, string>).filter(Boolean).join(", ")}
        </div>
      )}

      <div className="mt-[var(--spacing-lg)] border-t border-[color:var(--border)] pt-[var(--spacing-md)]">
        {order.status === "refunded" ? (
          <span className="text-[length:var(--text-sm)] text-[color:var(--muted)]">This order was refunded.</span>
        ) : refundable ? (
          confirm ? (
            <div className="flex items-center gap-[var(--spacing-sm)]">
              <button
                disabled={pending}
                onClick={doRefund}
                className="rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-md)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold text-[color:var(--danger)]"
              >
                {pending ? "Refunding…" : "Confirm refund"}
              </button>
              <button onClick={() => setConfirm(false)} className="text-[length:var(--text-sm)] text-[color:var(--muted)]">
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirm(true)}
              className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-[var(--spacing-md)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold text-[color:var(--ink)] active:bg-[color:var(--surface-2)]"
            >
              Refund order
            </button>
          )
        ) : (
          <span className="text-[length:var(--text-sm)] text-[color:var(--faint)]">Not refundable in this state.</span>
        )}
        {error && (
          <p role="alert" className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
