"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import Link from "next/link";
import { formatPrice } from "./ProductCard";
import { orderStatusMeta } from "@/lib/orderStatus";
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
        <span className="relative grid h-16 w-16 place-items-center">
          <span className="absolute inset-0 animate-ping rounded-[var(--radius-full)] bg-[color:var(--accent-soft)]" />
          <span className="grid h-12 w-12 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface)] text-[color:var(--accent)] shadow-[var(--shadow-soft)]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </span>
        </span>
        <div className="mt-[var(--spacing-md)] text-[length:var(--text-lg)] font-bold text-[color:var(--ink)]">Confirming your payment…</div>
        <div className="mt-[var(--spacing-2xs)] text-[length:var(--text-sm)] text-[color:var(--muted)]">
          This takes a moment. You can keep this open.
        </div>
      </Centered>
    );
  }

  const paid = order.status === "paid" || order.status === "completed" || order.status === "processing" || order.status === "shipped";
  const refunded = order.status === "refunded";
  const meta = orderStatusMeta(order.status);

  return (
    <section className="pb-[var(--spacing-3xl)] pt-[var(--spacing-md)]">
      <Link
        href="/orders"
        className="flex items-center gap-1 text-[length:var(--text-sm)] font-semibold text-[color:var(--muted)] active:text-[color:var(--ink)]"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        My orders
      </Link>

      <div className="mt-[var(--spacing-lg)] flex flex-col items-center text-center">
        <span
          className="grid h-16 w-16 place-items-center rounded-[var(--radius-full)] shadow-[var(--shadow-soft)]"
          style={{
            background: paid ? "var(--accent-soft)" : "var(--surface)",
            color: paid ? "var(--success)" : meta.color,
          }}
        >
          {paid ? (
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M5 12.5l4.2 4.2L19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className="text-[length:var(--text-2xl)]">{meta.emoji}</span>
          )}
        </span>
        <h1 className="mt-[var(--spacing-md)] text-[length:var(--text-2xl)] font-extrabold tracking-[-0.02em]">
          {paid ? "Payment confirmed" : meta.label}
        </h1>
        {order.orderNumber !== null && (
          <div className="tnum mt-1 rounded-[var(--radius-full)] bg-[color:var(--surface)] px-[var(--spacing-sm)] py-1 text-[length:var(--text-sm)] font-bold text-[color:var(--muted)]">
            Order #{order.orderNumber}
          </div>
        )}
      </div>

      <div className="card mt-[var(--spacing-lg)] p-[var(--spacing-md)]">
        <ul className="flex flex-col gap-[var(--spacing-sm)]">
          {order.lines.map((l, i) => (
            <li key={i} className="flex items-center gap-[var(--spacing-sm)]">
              <OrderThumb url={l.thumb} alt={l.name} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[length:var(--text-md)] font-semibold text-[color:var(--ink)]">{l.name}</div>
                <div className="tnum text-[length:var(--text-xs)] text-[color:var(--muted)]">
                  {l.quantity} × {formatPrice({ price: l.unitPrice, currency: l.currency })}
                </div>
              </div>
              <span className="tnum shrink-0 font-semibold">{formatPrice({ price: l.unitPrice * l.quantity, currency: l.currency })}</span>
            </li>
          ))}
        </ul>
        <div className="mt-[var(--spacing-md)] flex justify-between border-t border-[color:var(--border)] pt-[var(--spacing-sm)] text-[length:var(--text-md)] font-extrabold">
          <span>Total</span>
          <span className="tnum">{formatPrice({ price: order.total, currency: order.currency })}</span>
        </div>
      </div>

      {order.grant && <DigitalAccess grant={order.grant} />}

      {order.shipment && <Tracking shipment={order.shipment} />}

      {paid && (
        <p className="mt-[var(--spacing-md)] text-center text-[length:var(--text-sm)] text-[color:var(--muted)]">
          We&rsquo;ve sent your confirmation. Thanks for shopping!
        </p>
      )}

      <div className="mt-[var(--spacing-lg)] flex items-center justify-center gap-[var(--spacing-sm)] text-[length:var(--text-xs)] text-[color:var(--faint)]">
        <Link href="/orders" className="font-semibold text-[color:var(--muted)] active:text-[color:var(--ink)]">
          All orders
        </Link>
        <span>·</span>
        <a href="https://t.me" target="_blank" rel="noreferrer" className="font-semibold text-[color:var(--muted)] active:text-[color:var(--ink)]">
          Get help
        </a>
      </div>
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
          className="btn-primary flex h-12 w-full items-center justify-center gap-2 text-[length:var(--text-md)]"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Open / Download
        </a>
      ) : (
        <p className="text-[length:var(--text-sm)] text-[color:var(--muted)]">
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
    <div className="card mt-[var(--spacing-lg)] p-[var(--spacing-md)]">
      <h2 className="text-[length:var(--text-lg)] font-extrabold tracking-[-0.01em]">Tracking</h2>

      {/* Horizontal stepper with a connecting rail. */}
      <ol className="mt-[var(--spacing-lg)] flex items-start">
        {STEPS.map((label, i) => {
          const done = i <= idx;
          const isLast = i === STEPS.length - 1;
          return (
            <li key={label} className="relative flex flex-1 flex-col items-center">
              {!isLast && (
                <span
                  className="absolute left-1/2 top-[11px] h-[3px] w-full"
                  style={{ background: i < idx ? "var(--accent)" : "var(--border)" }}
                />
              )}
              <span
                className="relative z-10 grid h-6 w-6 place-items-center rounded-[var(--radius-full)] text-[length:var(--text-2xs)] font-bold transition"
                style={{
                  background: done ? "var(--accent)" : "var(--surface-2)",
                  color: done ? "var(--accent-ink)" : "var(--faint)",
                  boxShadow: i === idx ? "0 0 0 4px var(--accent-soft)" : "none",
                }}
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className="mt-2 text-center text-[length:var(--text-2xs)] font-semibold"
                style={{ color: done ? "var(--ink)" : "var(--faint)" }}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {shipment.trackingUrl && (
        <a
          href={shipment.trackingUrl}
          target="_blank"
          rel="noreferrer"
          className="btn-ghost mt-[var(--spacing-lg)] flex h-11 items-center justify-center gap-2 text-[length:var(--text-sm)]"
        >
          Track delivery{shipment.carrier ? ` · ${shipment.carrier}` : ""}
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M7 17L17 7M17 7H9M17 7v8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      )}

      {shipment.podPhoto && (
        <div className="mt-[var(--spacing-md)]">
          <div className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">Proof of delivery</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shipment.podPhoto} alt="Proof of delivery" className="mt-[var(--spacing-2xs)] w-full rounded-[var(--radius-md)] border border-[color:var(--border)]" />
        </div>
      )}

      {events.length > 0 && (
        <ul className="mt-[var(--spacing-lg)] space-y-[var(--spacing-xs)] border-t border-[color:var(--border)] pt-[var(--spacing-md)]">
          {events.map((e, i) => (
            <li key={i} className="flex items-center gap-[var(--spacing-sm)] text-[length:var(--text-sm)] capitalize text-[color:var(--muted)]">
              <span className="chip-dot" style={{ color: i === 0 ? "var(--accent)" : "var(--faint)" }} />
              {e.status.replace(/_/g, " ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OrderThumb({ url, alt }: { url: string | null; alt: string }) {
  return (
    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-2)]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="grid h-full w-full place-items-center text-[color:var(--faint)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3 16l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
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
