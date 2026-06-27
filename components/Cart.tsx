"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useCart } from "@/lib/cart";
import { formatPrice } from "./ProductCard";

/** Cart (page 3.1). Physical goods, single-rail by construction. */
export function Cart() {
  const { items, setQty, remove, subtotal, count } = useCart();
  const router = useRouter();
  // Live server pricing from catalog snapshots — matches what checkout will charge.
  const quote = useQuery(api.products.quoteCart, {
    items: items.map((i) => ({
      productId: i.productId as Id<"products">,
      variantId: i.variantId as Id<"variants">,
      quantity: i.quantity,
    })),
  });
  const displaySubtotal = quote?.subtotal ?? subtotal;
  const total = quote?.total ?? subtotal;

  if (items.length === 0) {
    return (
      <section className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
        <span className="grid h-16 w-16 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface)] text-[color:var(--faint)] shadow-[var(--shadow-soft)]">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M6 7h13l-1.2 8.4a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L6 7zM6 7L5.2 4H3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h1 className="mt-[var(--spacing-md)] text-[length:var(--text-lg)] font-bold text-[color:var(--ink)]">
          Your cart is empty
        </h1>
        <p className="mt-1 text-[length:var(--text-sm)] text-[color:var(--muted)]">
          Find something worth the tap.
        </p>
        <Link href="/" className="btn-primary mt-[var(--spacing-lg)] flex h-11 items-center px-[var(--spacing-xl)] text-[length:var(--text-md)]">
          Browse the store
        </Link>
      </section>
    );
  }

  const currency = quote?.currency ?? items[0].currency;

  return (
    <section className="pb-[calc(var(--spacing-3xl)+var(--spacing-2xl))] pt-[var(--spacing-md)]">
      <h1 className="text-[length:var(--text-2xl)] font-extrabold tracking-[-0.02em]">Cart</h1>
      <p className="mt-1 text-[length:var(--text-sm)] text-[color:var(--muted)]">
        {count} {count === 1 ? "item" : "items"}
      </p>

      <ul className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
        {items.map((i) => (
          <li key={i.variantId} className="card flex items-center gap-[var(--spacing-md)] p-[var(--spacing-sm)]">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[length:var(--text-md)] font-bold text-[color:var(--ink)]">{i.name}</div>
              <div className="tnum mt-0.5 text-[length:var(--text-xs)] text-[color:var(--muted)]">
                {formatPrice({ price: i.unitPrice, currency: i.currency })} each
              </div>
              <button
                onClick={() => remove(i.variantId)}
                className="mt-[var(--spacing-xs)] text-[length:var(--text-xs)] font-semibold text-[color:var(--faint)] active:text-[color:var(--danger)]"
              >
                Remove
              </button>
            </div>

            <div className="flex flex-col items-end gap-[var(--spacing-xs)]">
              <span className="tnum text-[length:var(--text-md)] font-extrabold text-[color:var(--ink)]">
                {formatPrice({ price: i.unitPrice * i.quantity, currency: i.currency })}
              </span>
              <div className="flex items-center gap-1 rounded-[var(--radius-full)] bg-[color:var(--surface-2)] p-1">
                <Stepper label="Decrease" onClick={() => setQty(i.variantId, i.quantity - 1)}>−</Stepper>
                <span className="tnum w-6 text-center text-[length:var(--text-sm)] font-bold">{i.quantity}</span>
                <Stepper label="Increase" onClick={() => setQty(i.variantId, i.quantity + 1)}>+</Stepper>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="card mt-[var(--spacing-lg)] space-y-[var(--spacing-xs)] p-[var(--spacing-md)]">
        <Row label="Subtotal" value={formatPrice({ price: displaySubtotal, currency })} />
        <Row
          label="Delivery"
          value={quote ? formatPrice({ price: quote.deliveryFee, currency }) : "—"}
          muted={!quote}
        />
        {quote?.tax && (
          <Row label={quote.tax.label} value={formatPrice({ price: quote.tax.amount, currency })} />
        )}
        <div className="my-[var(--spacing-xs)] h-px bg-[color:var(--border)]" />
        <div className="flex items-center justify-between">
          <span className="text-[length:var(--text-md)] font-bold">Total</span>
          <span className="tnum text-[length:var(--text-lg)] font-extrabold text-[color:var(--ink)]">
            {formatPrice({ price: total, currency })}
          </span>
        </div>
      </div>

      <p className="mt-[var(--spacing-md)] flex items-center justify-center gap-1.5 text-[length:var(--text-xs)] text-[color:var(--muted)]">
        <span className="chip-dot" style={{ color: "var(--success)" }} />
        Stock is reserved when you start checkout.
      </p>

      <div className="glass safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--border)]">
        <div className="mx-auto flex max-w-screen-sm items-center gap-[var(--spacing-md)] px-[var(--spacing-md)] py-[var(--spacing-sm)]">
          <div className="min-w-0">
            <div className="text-[length:var(--text-2xs)] text-[color:var(--faint)]">Total</div>
            <div className="tnum truncate text-[length:var(--text-md)] font-extrabold">
              {formatPrice({ price: total, currency })}
            </div>
          </div>
          <button
            onClick={() => router.push("/checkout")}
            className="btn-primary ml-auto h-12 flex-1 px-[var(--spacing-lg)] text-[length:var(--text-md)]"
          >
            Checkout →
          </button>
        </div>
      </div>
    </section>
  );
}

function Stepper({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className="grid h-7 w-7 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface)] text-[length:var(--text-md)] font-bold text-[color:var(--ink)] transition active:scale-90"
    >
      {children}
    </button>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between text-[length:var(--text-sm)]">
      <span className="text-[color:var(--muted)]">{label}</span>
      <span className={muted ? "text-[color:var(--faint)]" : "tnum font-semibold text-[color:var(--ink)]"}>{value}</span>
    </div>
  );
}
