"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

const NEXT: Record<string, string[]> = {
  pending: ["dispatched", "failed"],
  dispatched: ["in_transit", "out_for_delivery", "delivered", "failed"],
  in_transit: ["out_for_delivery", "delivered", "failed"],
  out_for_delivery: ["delivered", "failed", "returned"],
  delivered: [],
  failed: ["returned"],
  returned: [],
};

type ShipmentStatus =
  | "pending" | "dispatched" | "in_transit" | "out_for_delivery" | "delivered" | "failed" | "returned";

/** Dispatch & tracking (page 4.4) — attach tracking, advance shipment, POD on delivery. */
export function OwnerOrderDispatch({
  token,
  orderId,
  onClose,
  inSplit,
}: {
  token: string;
  orderId: string;
  onClose: () => void;
  inSplit?: boolean;
}) {
  const order = useQuery(api.fulfillment.ownerOrder, { token, orderId: orderId as Id<"orders"> });
  const attach = useMutation(api.fulfillment.attachTracking);
  const advance = useMutation(api.fulfillment.advanceShipment);

  const [link, setLink] = useState("");
  const [carrier, setCarrier] = useState("");
  const [num, setNum] = useState("");
  const [pod, setPod] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (order === undefined) return <p className="mt-[var(--spacing-lg)] text-[color:var(--tg-hint)]">Loading…</p>;
  if (order === null) {
    return (
      <p className="mt-[var(--spacing-lg)] text-[color:var(--tg-hint)]">
        Order not found. <button onClick={onClose} className="underline">Back</button>
      </p>
    );
  }

  const shipment = order.shipment;
  const nexts = shipment ? NEXT[shipment.status] ?? [] : [];

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    }
  }

  const oid = orderId as Id<"orders">;

  return (
    <div className="card p-[var(--spacing-md)] lg:p-[var(--spacing-lg)]">
      <button
        onClick={onClose}
        className={[
          "text-[length:var(--text-sm)] font-semibold text-[color:var(--muted)] active:text-[color:var(--ink)]",
          inSplit ? "lg:hidden" : "",
        ].join(" ")}
      >
        ← Back
      </button>
      <h2 className="mt-[var(--spacing-sm)] text-[length:var(--text-xl)] font-extrabold tracking-[-0.01em] lg:mt-0">
        Order #{order.orderNumber ?? "—"}
      </h2>
      <div className="mt-1 flex flex-wrap items-center gap-[var(--spacing-xs)] text-[length:var(--text-xs)] text-[color:var(--muted)]">
        <span className="rounded-[var(--radius-full)] bg-[color:var(--surface-2)] px-2 py-0.5 font-semibold capitalize">{order.status}</span>
        <span>·</span>
        <span className="capitalize">shipment: {shipment?.status ?? "—"}</span>
      </div>

      {/* Items */}
      <ul className="mt-[var(--spacing-md)] flex flex-col gap-[var(--spacing-xs)]">
        {order.lines.map((l, i) => (
          <li key={i} className="flex items-center gap-[var(--spacing-sm)]">
            <ItemThumb url={l.thumb} alt={l.name} />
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

      {/* Attach tracking */}
      <div className="mt-[var(--spacing-lg)]">
        <h3 className="text-[length:var(--text-sm)] font-medium text-[color:var(--tg-hint)]">Tracking</h3>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste courier link" className={inputCls} />
        <div className="my-[var(--spacing-2xs)] text-center text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">or</div>
        <div className="flex gap-[var(--spacing-xs)]">
          <input value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="carrier (dhl/ups/fedex)" className={inputCls} />
          <input value={num} onChange={(e) => setNum(e.target.value)} placeholder="number" className={inputCls} />
        </div>
        <button
          onClick={() => run(() => attach({ token, orderId: oid, trackingUrl: link || undefined, carrier: carrier || undefined, trackingNumber: num || undefined }))}
          className="mt-[var(--spacing-sm)] rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-md)] py-[var(--spacing-2xs)] text-[length:var(--text-sm)]"
        >
          Attach tracking
        </button>
        {shipment?.trackingUrl && (
          <p className="mt-[var(--spacing-2xs)] text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
            Current: {shipment.carrier ?? "link"} · {shipment.trackingUrl}
          </p>
        )}
      </div>

      {/* Advance status */}
      <div className="mt-[var(--spacing-lg)]">
        <h3 className="text-[length:var(--text-sm)] font-medium text-[color:var(--tg-hint)]">Advance status</h3>
        {nexts.length === 0 ? (
          <p className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">No further transitions.</p>
        ) : (
          <div className="mt-[var(--spacing-xs)] flex flex-wrap gap-[var(--spacing-xs)]">
            {nexts.map((n) => (
              <button
                key={n}
                onClick={() => run(() => advance({ token, orderId: oid, status: n as ShipmentStatus, podPhoto: n === "delivered" && pod ? pod : undefined }))}
                className="rounded-[var(--radius-full)] bg-[color:var(--tg-accent)] px-[var(--spacing-md)] py-[var(--spacing-2xs)] text-[length:var(--text-sm)] text-[color:var(--tg-accent-text)]"
              >
                {n.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        )}
        {nexts.includes("delivered") && (
          <input value={pod} onChange={(e) => setPod(e.target.value)} placeholder="Proof-of-delivery photo URL (optional)" className={`${inputCls} mt-[var(--spacing-sm)]`} />
        )}
      </div>

      {error && (
        <p role="alert" className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--color-error)]">
          {error}
        </p>
      )}
    </div>
  );
}

const inputCls =
  "w-full rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] py-[var(--spacing-2xs)] text-[length:var(--text-md)] outline-none";

function ItemThumb({ url, alt }: { url: string | null; alt: string }) {
  return (
    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-[color:var(--surface-2)]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : null}
    </div>
  );
}
