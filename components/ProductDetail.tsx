"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatPrice } from "./ProductCard";
import { getInitDataRaw, openInvoice } from "@/lib/tma";
import { useCart } from "@/lib/cart";
import { track } from "@/lib/analytics";

/**
 * ProductDetail (page 2.2) — description, images, variants with live availability (FR-3).
 * The "Pay with Stars" CTA is a PLACEHOLDER here: native MainButton + Stars checkout
 * is the next Slice-1 step (A4/B4). Disabled until then so nothing misleads.
 */
export function ProductDetail({ productId }: { productId: string }) {
  const product = useQuery(api.products.getProduct, {
    productId: productId as Id<"products">,
  });
  const createStarsInvoice = useAction(api.payments.createStarsInvoice);
  const cart = useCart();
  const router = useRouter();
  const [variantId, setVariantId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (product) track("product_viewed", { productId: product._id });
  }, [product]);

  if (product === undefined) {
    return <div className="py-[var(--spacing-2xl)] text-[color:var(--tg-hint)]">Loading…</div>;
  }
  if (product === null) {
    return (
      <div className="py-[var(--spacing-2xl)] text-[color:var(--tg-hint)]">
        This product isn&rsquo;t available.
      </div>
    );
  }

  const selected = product.variants.find((v) => v._id === variantId) ?? product.variants[0];
  const unitPrice = product.price + (selected?.priceDelta ?? 0);
  const allOut = product.variants.length > 0 && product.variants.every((v) => v.availability <= 0);

  const productIdTyped = product._id;
  const selectedVariantId = selected?._id;
  const isPhysical = product.type === "physical";

  function addToCart() {
    if (!selected) return;
    cart.add({
      productId: productIdTyped,
      variantId: selected._id,
      name: product!.name,
      unitPrice,
      currency: product!.currency,
      quantity: 1,
    });
    track("add_to_cart", { productId: productIdTyped });
    setAdded(true);
  }

  async function handlePay() {
    setError(null);
    const initDataRaw = getInitDataRaw();
    if (!initDataRaw) {
      setError("Open this store inside Telegram to pay with Stars.");
      return;
    }
    setBusy(true);
    track("checkout_started", { rail: "stars" });
    try {
      const { invoiceLink, orderId } = await createStarsInvoice({
        initDataRaw,
        productId: productIdTyped,
        variantId: selectedVariantId,
      });
      const status = await openInvoice(invoiceLink);
      if (status === "paid") {
        router.push(`/order/${orderId}`);
        return;
      }
      if (status === "failed") setError("Payment didn't go through. Please try again.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="py-[var(--spacing-lg)]">
      <div className="aspect-square w-full overflow-hidden rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)]">
        {product.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.images[0]} alt={product.name} className="h-full w-full object-cover" />
        ) : null}
      </div>

      <h1 className="mt-[var(--spacing-md)] text-[length:var(--text-2xl)] font-bold">
        {product.name}
      </h1>
      <div className="mt-[var(--spacing-2xs)] text-[length:var(--text-lg)] font-semibold">
        {formatPrice({ price: unitPrice, currency: product.currency })}
      </div>
      <p className="mt-[var(--spacing-sm)] text-[length:var(--text-md)] text-[color:var(--tg-hint)]">
        {product.description}
      </p>

      {product.variants.length > 1 && (
        <div className="mt-[var(--spacing-lg)] flex flex-wrap gap-[var(--spacing-xs)]">
          {product.variants.map((v) => {
            const out = v.availability <= 0;
            const active = (selected?._id ?? null) === v._id;
            return (
              <button
                key={v._id}
                disabled={out}
                onClick={() => setVariantId(v._id)}
                className={[
                  "rounded-[var(--radius-full)] px-[var(--spacing-md)] py-[var(--spacing-2xs)] text-[length:var(--text-sm)]",
                  out
                    ? "text-[color:var(--tg-hint)] line-through opacity-50"
                    : active
                      ? "bg-[color:var(--tg-accent)] text-[color:var(--tg-accent-text)]"
                      : "bg-[color:var(--tg-secondary-bg)]",
                ].join(" ")}
              >
                {v.name}
                {out ? " · sold out" : ""}
              </button>
            );
          })}
        </div>
      )}

      {isPhysical ? (
        <>
          <button
            disabled={allOut}
            onClick={addToCart}
            className="mt-[var(--spacing-xl)] w-full rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] py-[var(--spacing-sm)] text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)] disabled:opacity-50"
          >
            {allOut ? "Out of stock" : added ? "Added ✓" : "Add to cart"}
          </button>
          {added && (
            <button
              onClick={() => router.push("/cart")}
              className="mt-[var(--spacing-sm)] w-full text-[length:var(--text-sm)] text-[color:var(--tg-link)] underline"
            >
              Go to cart
            </button>
          )}
        </>
      ) : (
        <button
          disabled={allOut || busy}
          onClick={handlePay}
          className="mt-[var(--spacing-xl)] w-full rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] py-[var(--spacing-sm)] text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)] disabled:opacity-50"
        >
          {allOut ? "Out of stock" : busy ? "Opening…" : "Pay with Stars"}
        </button>
      )}

      {error && (
        <p
          role="alert"
          className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--color-error)]"
        >
          {error}
        </p>
      )}
    </section>
  );
}
