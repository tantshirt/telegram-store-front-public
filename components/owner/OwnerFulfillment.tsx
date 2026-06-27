"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { OwnerOrderDispatch } from "./OwnerOrderDispatch";
import { DetailPlaceholder, SplitList } from "./SplitView";

/** Fulfillment queue (page 4.3) — paid physical orders, oldest first. Desktop: list + detail split. */
export function OwnerFulfillment({ token }: { token: string }) {
  const queue = useQuery(api.fulfillment.queue, { token });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(260px,340px)_1fr] lg:gap-[var(--spacing-xl)]">
      <div className={openId ? "hidden lg:block" : ""}>
        <SplitList
          loading={queue === undefined}
          empty={queue?.length === 0}
          emptyText="Nothing to ship right now. Nicely done."
        >
          {queue?.map((o) => (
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
                <span>
                  <span className="block text-[length:var(--text-md)] font-bold">#{o.orderNumber ?? "—"}</span>
                  <span className="block text-[length:var(--text-xs)] capitalize text-[color:var(--muted)]">{o.status}</span>
                </span>
                <span className="text-[length:var(--text-xs)] text-[color:var(--faint)]">{ageLabel(o.createdAt)}</span>
              </button>
            </li>
          ))}
        </SplitList>
      </div>

      <div className={!openId ? "hidden lg:block" : ""}>
        {openId ? (
          <OwnerOrderDispatch token={token} orderId={openId} onClose={() => setOpenId(null)} inSplit />
        ) : (
          <DetailPlaceholder text="Select an order to dispatch." />
        )}
      </div>
    </div>
  );
}

function ageLabel(createdAt: number): string {
  const mins = Math.max(0, Math.floor((Date.now() - createdAt) / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}
