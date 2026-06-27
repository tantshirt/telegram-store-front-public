"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { OwnerOrderDispatch } from "./OwnerOrderDispatch";

/** Fulfillment queue (page 4.3) — paid physical orders, oldest first. */
export function OwnerFulfillment({ token }: { token: string }) {
  const queue = useQuery(api.fulfillment.queue, { token });
  const [openId, setOpenId] = useState<string | null>(null);

  if (openId) {
    return <OwnerOrderDispatch token={token} orderId={openId} onClose={() => setOpenId(null)} />;
  }

  return (
    <div className="mt-[var(--spacing-lg)]">
      <h2 className="text-[length:var(--text-lg)] font-semibold">Fulfillment queue</h2>
      {queue === undefined ? (
        <p className="mt-[var(--spacing-md)] text-[color:var(--tg-hint)]">Loading…</p>
      ) : queue.length === 0 ? (
        <p className="mt-[var(--spacing-2xl)] text-center text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          Nothing to ship right now. Nicely done.
        </p>
      ) : (
        <ul className="mt-[var(--spacing-sm)] divide-y divide-[color:var(--tg-secondary-bg)]">
          {queue.map((o) => (
            <li key={o._id} className="flex items-center justify-between py-[var(--spacing-md)]">
              <button onClick={() => setOpenId(o._id)} className="text-left">
                <div className="text-[length:var(--text-md)] font-medium">#{o.orderNumber ?? "—"}</div>
                <div className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">{o.status}</div>
              </button>
              <span className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">open ›</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
