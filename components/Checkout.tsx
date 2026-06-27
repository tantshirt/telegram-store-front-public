"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction, useQuery } from "convex/react";
import { TonConnectButton, useTonConnectUI } from "@tonconnect/ui-react";
import { beginCell } from "@ton/core";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useCart } from "@/lib/cart";
import { getInitDataRaw } from "@/lib/tma";
import { track } from "@/lib/analytics";
import { formatPrice } from "./ProductCard";

/**
 * Physical checkout (page 3.2) — shipping address + on-chain TON payment.
 * Creates a memo-bound order, asks the buyer's TON wallet (TON Connect) to send the
 * EXACT amount with that memo, then routes to the order page where the Convex watcher
 * confirms payment live. Card details never touch us — funds settle on-chain.
 */
export function Checkout() {
  const { items } = useCart();
  const createTonCheckout = useAction(api.ton.createTonCheckout);
  const [tonConnectUI] = useTonConnectUI();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", line1: "", city: "", postcode: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localSubtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const quote = useQuery(api.products.quoteCart, {
    items: items.map((i) => ({
      productId: i.productId as Id<"products">,
      variantId: i.variantId as Id<"variants">,
      quantity: i.quantity,
    })),
    address: form,
  });
  const subtotal = quote?.subtotal ?? localSubtotal;
  const currency = quote?.currency ?? items[0]?.currency ?? "TON";
  const total = quote?.total ?? subtotal;

  if (items.length === 0) {
    return <section className="py-[var(--spacing-2xl)] text-center text-[color:var(--muted)]">Your cart is empty.</section>;
  }

  async function pay() {
    setError(null);
    const initDataRaw = getInitDataRaw();
    if (!initDataRaw) {
      setError("Open this store inside Telegram to check out.");
      return;
    }
    setBusy(true);
    track("checkout_started", { rail: "ton" });
    try {
      // 1) Reserve stock + create the memo-bound on-chain invoice.
      const { orderId, ton } = await createTonCheckout({
        initDataRaw,
        items: items.map((i) => ({
          productId: i.productId as Id<"products">,
          variantId: i.variantId as Id<"variants">,
          quantity: i.quantity,
        })),
        address: form,
      });

      // 2) Ask the wallet to send the EXACT amount carrying the order memo as a comment.
      const payload = beginCell().storeUint(0, 32).storeStringTail(ton.comment).endCell().toBoc().toString("base64");
      await tonConnectUI.sendTransaction({
        validUntil: ton.validUntil,
        messages: [{ address: ton.address, amount: ton.amountNano, payload }],
      });

      // 3) The watcher confirms on-chain; the order page shows live status.
      router.push(`/order/${orderId}`);
    } catch (e) {
      // A user-cancelled wallet prompt still leaves a pending order they can pay later.
      setError(e instanceof Error ? e.message : "Couldn't start the payment.");
      setBusy(false);
    }
  }

  return (
    <section className="pb-[calc(var(--spacing-3xl)+var(--spacing-2xl))] pt-[var(--spacing-md)]">
      <h1 className="text-[length:var(--text-2xl)] font-extrabold tracking-[-0.02em]">Checkout</h1>
      <p className="mt-1 text-[length:var(--text-sm)] text-[color:var(--muted)]">Ship it, then pay with TON.</p>

      <div className="card mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-md)] p-[var(--spacing-md)]">
        {(["name", "line1", "city", "postcode"] as const).map((field) => (
          <label key={field} className="flex flex-col gap-[var(--spacing-2xs)]">
            <span className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
              {LABELS[field]}
            </span>
            <input
              value={form[field]}
              onChange={(e) => setForm({ ...form, [field]: e.target.value })}
              placeholder={LABELS[field]}
              className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]"
            />
          </label>
        ))}
      </div>

      <div className="card mt-[var(--spacing-md)] space-y-[var(--spacing-xs)] p-[var(--spacing-md)]">
        <SummaryRow label="Subtotal" value={formatPrice({ price: subtotal, currency })} />
        <SummaryRow label="Delivery" value={quote ? formatPrice({ price: quote.deliveryFee, currency }) : "—"} muted={!quote} />
        {quote?.tax && <SummaryRow label={quote.tax.label} value={formatPrice({ price: quote.tax.amount, currency })} />}
        <div className="my-[var(--spacing-xs)] h-px bg-[color:var(--border)]" />
        <div className="flex items-center justify-between">
          <span className="text-[length:var(--text-md)] font-bold">Total</span>
          <span className="tnum text-[length:var(--text-lg)] font-extrabold">{formatPrice({ price: total, currency })}</span>
        </div>
      </div>

      <div className="mt-[var(--spacing-md)] flex items-center justify-between gap-[var(--spacing-sm)] rounded-[var(--radius-md)] bg-[color:var(--surface-2)] px-[var(--spacing-sm)] py-[var(--spacing-xs)]">
        <span className="text-[length:var(--text-xs)] text-[color:var(--muted)]">Your wallet</span>
        <TonConnectButton />
      </div>

      {error && (
        <p role="alert" className="mt-[var(--spacing-md)] rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
          {error}
        </p>
      )}

      <div className="glass safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--border)]">
        <div className="mx-auto flex max-w-screen-sm items-center gap-[var(--spacing-md)] px-[var(--spacing-md)] py-[var(--spacing-sm)]">
          <div className="min-w-0">
            <div className="text-[length:var(--text-2xs)] text-[color:var(--faint)]">Total</div>
            <div className="tnum truncate text-[length:var(--text-md)] font-extrabold">{formatPrice({ price: total, currency })}</div>
          </div>
          <button
            onClick={pay}
            disabled={busy || !form.name || !form.line1}
            className="btn-primary ml-auto h-12 flex-1 px-[var(--spacing-lg)] text-[length:var(--text-md)]"
          >
            {busy ? "Confirm in wallet…" : "Pay with TON"}
          </button>
        </div>
      </div>
    </section>
  );
}

const LABELS = { name: "Full name", line1: "Address", city: "City", postcode: "Postcode" } as const;

function SummaryRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between text-[length:var(--text-sm)]">
      <span className="text-[color:var(--muted)]">{label}</span>
      <span className={muted ? "text-[color:var(--faint)]" : "tnum font-semibold text-[color:var(--ink)]"}>{value}</span>
    </div>
  );
}
