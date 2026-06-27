"use client";

import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { formatPrice } from "./ProductCard";

/** Cart (page 3.1). Physical goods, single-rail by construction. */
export function Cart() {
  const { items, setQty, remove, subtotal } = useCart();
  const router = useRouter();

  if (items.length === 0) {
    return (
      <section className="py-[var(--spacing-2xl)] text-center text-[color:var(--tg-hint)]">
        Your cart is empty.
      </section>
    );
  }

  const currency = items[0].currency;

  return (
    <section className="py-[var(--spacing-lg)]">
      <h1 className="text-[length:var(--text-xl)] font-semibold">Cart</h1>

      <ul className="mt-[var(--spacing-lg)] divide-y divide-[color:var(--tg-secondary-bg)]">
        {items.map((i) => (
          <li key={i.variantId} className="flex items-center justify-between py-[var(--spacing-md)]">
            <div>
              <div className="text-[length:var(--text-md)] font-medium">{i.name}</div>
              <div className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
                {formatPrice({ price: i.unitPrice, currency: i.currency })} each
              </div>
            </div>
            <div className="flex items-center gap-[var(--spacing-sm)]">
              <button onClick={() => setQty(i.variantId, i.quantity - 1)} className={stepBtn}>−</button>
              <span className="w-5 text-center text-[length:var(--text-md)]">{i.quantity}</span>
              <button onClick={() => setQty(i.variantId, i.quantity + 1)} className={stepBtn}>+</button>
              <button onClick={() => remove(i.variantId)} className="ml-[var(--spacing-xs)] text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">remove</button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-[var(--spacing-lg)] space-y-[var(--spacing-2xs)] text-[length:var(--text-md)]">
        <div className="flex justify-between font-semibold">
          <span>Subtotal</span>
          <span>{formatPrice({ price: subtotal, currency })}</span>
        </div>
        <p className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
          Delivery &amp; tax calculated at checkout.
        </p>
      </div>

      <p className="mt-[var(--spacing-md)] text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
        Items are reserved while you check out, so they won&rsquo;t sell out from under you.
      </p>

      <button
        onClick={() => router.push("/checkout")}
        className="mt-[var(--spacing-lg)] w-full rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] py-[var(--spacing-sm)] text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)]"
      >
        Checkout
      </button>
    </section>
  );
}

const stepBtn =
  "h-7 w-7 rounded-[var(--radius-full)] bg-[color:var(--tg-secondary-bg)] text-[length:var(--text-md)]";
