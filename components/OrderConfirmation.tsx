"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatPrice } from "./ProductCard";
import { track } from "@/lib/analytics";

/**
 * Order confirmation / proof (pages 1.4 / 2.4). Reactive: shows "Confirming…" while
 * the webhook fulfills, then flips to "Paid · Order #N" the instant fulfillStars runs
 * — no refresh (FR-11/FR-12). The confirmation DM is delivered separately via the outbox.
 */
export function OrderConfirmation({ orderId }: { orderId: string }) {
  const order = useQuery(api.orders.get, { orderId: orderId as Id<"orders"> });
  const paidFired = useRef(false);

  useEffect(() => {
    if (order && order.status !== "pending_payment" && !paidFired.current) {
      paidFired.current = true;
      if (order.status !== "cancelled" && order.status !== "refunded") {
        track("order_paid", { orderId, orderNumber: order.orderNumber });
      }
    }
  }, [order, orderId]);

  if (order === undefined) {
    return <Centered>Loading…</Centered>;
  }
  if (order === null) {
    return <Centered>We couldn&rsquo;t find that order.</Centered>;
  }

  if (order.status === "pending_payment") {
    return (
      <Centered>
        <div className="text-[length:var(--text-lg)] font-medium">Confirming your payment…</div>
        <div className="mt-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          This takes a moment. You can keep this open.
        </div>
      </Centered>
    );
  }

  const paid = order.status === "paid" || order.status === "completed" || order.status === "processing";

  return (
    <section className="py-[var(--spacing-xl)]">
      <div className="text-center">
        <div className="text-[length:var(--text-2xl)] font-bold text-[color:var(--color-success)]">
          {paid ? "✓ Paid" : order.status === "refunded" ? "Refunded" : order.status}
        </div>
        {order.orderNumber !== null && (
          <div className="mt-[var(--spacing-2xs)] font-mono text-[length:var(--text-lg)] font-semibold">
            Order #{order.orderNumber}
          </div>
        )}
      </div>

      <div className="mt-[var(--spacing-lg)] rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] p-[var(--spacing-lg)]">
        {order.lines.map((l, i) => (
          <div key={i} className="flex justify-between text-[length:var(--text-md)]">
            <span className="text-[color:var(--tg-hint)]">
              {l.quantity} × item
            </span>
            <span>{formatPrice({ price: l.unitPrice * l.quantity, currency: l.currency })}</span>
          </div>
        ))}
        <div className="mt-[var(--spacing-sm)] flex justify-between border-t border-[color:var(--tg-bg)] pt-[var(--spacing-sm)] text-[length:var(--text-md)] font-semibold">
          <span>Total</span>
          <span>{formatPrice({ price: order.total, currency: order.currency })}</span>
        </div>
      </div>

      {order.grant && <DigitalAccess grant={order.grant} />}

      {order.shipment && <Tracking shipment={order.shipment} />}

      {paid && (
        <p className="mt-[var(--spacing-md)] text-center text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          We&rsquo;ve sent your confirmation. Thanks!
        </p>
      )}
    </section>
  );
}

/** Digital access (page 2.5, FR-13) — download when active, revoked after refund. */
function DigitalAccess({ grant }: { grant: { assetRef: string; status: string } }) {
  if (grant.status === "revoked") {
    return (
      <p className="mt-[var(--spacing-lg)] text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
        Access revoked — this order was refunded.
      </p>
    );
  }
  return (
    <div className="mt-[var(--spacing-lg)]">
      {grant.assetRef ? (
        <a
          href={grant.assetRef}
          target="_blank"
          rel="noreferrer"
          className="block w-full rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] py-[var(--spacing-sm)] text-center text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)]"
        >
          Open / Download
        </a>
      ) : (
        <p className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          Your download will be available shortly.
        </p>
      )}
    </div>
  );
}

interface ShipmentView {
  status: string;
  trackingUrl: string | null;
  carrier: string | null;
  podPhoto: string | null;
  events: { status: string; at: number; note?: string }[];
}

const STEPS = ["Paid", "Preparing", "Dispatched", "Delivered"];

function stepIndex(status: string): number {
  if (status === "delivered") return 3;
  if (status === "dispatched" || status === "in_transit" || status === "out_for_delivery") return 2;
  if (status === "pending") return 1;
  return 1;
}

/** Live order tracking (page 3.3) — derived stepper + reverse-chron timeline + track link + POD. */
function Tracking({ shipment }: { shipment: ShipmentView }) {
  const idx = stepIndex(shipment.status);
  const events = [...shipment.events].sort((a, b) => b.at - a.at);

  return (
    <div className="mt-[var(--spacing-lg)]">
      <h2 className="text-[length:var(--text-lg)] font-semibold">Tracking</h2>

      <ol className="mt-[var(--spacing-md)] space-y-[var(--spacing-xs)]">
        {STEPS.map((label, i) => (
          <li key={label} className="flex items-center gap-[var(--spacing-sm)]">
            <span
              className="inline-block h-3 w-3 rounded-[var(--radius-full)]"
              style={{ background: i <= idx ? "var(--color-success)" : "var(--tg-hint)" }}
            />
            <span
              className="text-[length:var(--text-md)]"
              style={{ color: i <= idx ? "var(--tg-text)" : "var(--tg-hint)" }}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>

      {shipment.trackingUrl && (
        <a
          href={shipment.trackingUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-[var(--spacing-md)] inline-block text-[length:var(--text-sm)] text-[color:var(--tg-link)] underline"
        >
          Track delivery{shipment.carrier ? ` (${shipment.carrier})` : ""}
        </a>
      )}

      {shipment.podPhoto && (
        <div className="mt-[var(--spacing-md)]">
          <div className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">Delivered</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shipment.podPhoto} alt="Proof of delivery" className="mt-[var(--spacing-2xs)] w-full rounded-[var(--radius-md)]" />
        </div>
      )}

      {events.length > 0 && (
        <ul className="mt-[var(--spacing-lg)] space-y-[var(--spacing-2xs)] text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          {events.map((e, i) => (
            <li key={i}>{e.status.replace(/_/g, " ")}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center text-[color:var(--tg-hint)]">
      {children}
    </div>
  );
}
