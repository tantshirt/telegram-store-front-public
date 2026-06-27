"use client";

import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useCart } from "@/lib/cart";
import { getInitDataRaw } from "@/lib/tma";
import { track } from "@/lib/analytics";

/** Physical checkout (page 3.2) — address + redirect to Stripe hosted Checkout. */
export function Checkout() {
  const { items } = useCart();
  const createCheckout = useAction(api.physical.createPhysicalCheckout);
  const [form, setForm] = useState({ name: "", line1: "", city: "", postcode: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) {
    return <section className="py-[var(--spacing-2xl)] text-center text-[color:var(--tg-hint)]">Your cart is empty.</section>;
  }

  async function pay() {
    setError(null);
    const initDataRaw = getInitDataRaw();
    if (!initDataRaw) {
      setError("Open this store inside Telegram to check out.");
      return;
    }
    setBusy(true);
    track("checkout_started", { rail: "card" });
    try {
      const { checkoutUrl } = await createCheckout({
        initDataRaw,
        items: items.map((i) => ({
          productId: i.productId as Id<"products">,
          variantId: i.variantId as Id<"variants">,
          quantity: i.quantity,
        })),
        address: form,
        origin: window.location.origin,
      });
      // Card data is entered only on Stripe's hosted page — never here.
      window.location.href = checkoutUrl;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start checkout.");
      setBusy(false);
    }
  }

  return (
    <section className="py-[var(--spacing-lg)]">
      <h1 className="text-[length:var(--text-xl)] font-semibold">Shipping address</h1>
      <div className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-md)]">
        {(["name", "line1", "city", "postcode"] as const).map((field) => (
          <input
            key={field}
            value={form[field]}
            onChange={(e) => setForm({ ...form, [field]: e.target.value })}
            placeholder={LABELS[field]}
            className="h-11 rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] text-[length:var(--text-md)] outline-none"
          />
        ))}

        <button
          onClick={pay}
          disabled={busy || !form.name || !form.line1}
          className="h-11 rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)] disabled:opacity-50"
        >
          {busy ? "Redirecting…" : "Pay by card"}
        </button>
        <p className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
          🔒 Card details are entered on Stripe&rsquo;s secure page — never on this site.
        </p>
        {error && (
          <p role="alert" className="text-[length:var(--text-sm)] text-[color:var(--color-error)]">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

const LABELS = { name: "Full name", line1: "Address", city: "City", postcode: "Postcode" } as const;
