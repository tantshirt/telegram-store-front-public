"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatPrice, stockMeta } from "./ProductCard";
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
    return <DetailSkeleton />;
  }
  if (product === null) {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center text-[color:var(--muted)]">
        This product isn&rsquo;t available.
      </div>
    );
  }

  const selected = product.variants.find((v) => v._id === variantId) ?? product.variants[0];
  const unitPrice = product.price + (selected?.priceDelta ?? 0);
  const allOut = product.variants.length > 0 && product.variants.every((v) => v.availability <= 0);
  // Physical goods show live availability; digital goods aren't stock-limited.
  const liveStock = product.type === "physical" ? (selected?.availability ?? 0) : null;
  const stock = stockMeta(liveStock);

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

  const ctaLabel = isPhysical
    ? allOut
      ? "Out of stock"
      : added
        ? "Added to cart ✓"
        : "Add to cart"
    : allOut
      ? "Out of stock"
      : busy
        ? "Opening…"
        : "Pay with Stars";

  return (
    <section className="pb-[calc(var(--spacing-3xl)+var(--spacing-xl))] pt-[var(--spacing-md)]">
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-[color:var(--surface-2)] shadow-[var(--shadow-soft)]">
        {product.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.images[0]}
            alt={product.name}
            className={`h-full w-full object-cover ${allOut ? "opacity-50 grayscale" : ""}`}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-[color:var(--faint)]">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="8.5" cy="9" r="1.6" fill="currentColor" />
              <path d="M21 16l-5-5L5 21" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        )}
        <span className="absolute right-3 top-3 chip border border-[color:var(--border)] bg-[color:color-mix(in_oklch,var(--bg)_60%,transparent)] px-2.5 py-1 text-[length:var(--text-2xs)] font-semibold text-[color:var(--muted)] backdrop-blur-md">
          {isPhysical ? "Physical" : "Digital"}
        </span>
      </div>

      <div className="mt-[var(--spacing-lg)] flex items-start justify-between gap-[var(--spacing-md)]">
        <h1 className="text-balance text-[length:var(--text-2xl)] font-extrabold leading-tight tracking-[-0.02em]">
          {product.name}
        </h1>
        {stock && (
          <span
            className="chip mt-1 shrink-0 px-2.5 py-1.5 text-[length:var(--text-2xs)]"
            style={{ color: stock.tone === "out" ? "var(--faint)" : stock.tone === "low" ? "var(--warning)" : "var(--success)" }}
          >
            <span className="chip-dot" />
            {stock.label}
          </span>
        )}
      </div>

      <div className="tnum mt-[var(--spacing-2xs)] text-[length:var(--text-xl)] font-extrabold text-[color:var(--ink)]">
        {formatPrice({ price: unitPrice, currency: product.currency })}
      </div>

      <p className="mt-[var(--spacing-sm)] max-w-[68ch] text-pretty text-[length:var(--text-md)] leading-relaxed text-[color:var(--muted)]">
        {product.description}
      </p>

      {product.variants.length > 1 && (
        <div className="mt-[var(--spacing-lg)]">
          <div className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
            Options
          </div>
          <div className="mt-[var(--spacing-xs)] flex flex-wrap gap-[var(--spacing-xs)]">
            {product.variants.map((v) => {
              const out = v.availability <= 0;
              const active = (selected?._id ?? null) === v._id;
              return (
                <button
                  key={v._id}
                  disabled={out}
                  onClick={() => setVariantId(v._id)}
                  className={[
                    "rounded-[var(--radius-full)] border px-[var(--spacing-md)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold transition",
                    out
                      ? "border-[color:var(--border)] text-[color:var(--faint)] line-through"
                      : active
                        ? "border-transparent bg-[color:var(--accent)] text-[color:var(--accent-ink)]"
                        : "border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--ink)] active:bg-[color:var(--surface-2)]",
                  ].join(" ")}
                >
                  {v.name}
                  {out ? " · sold out" : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-[var(--spacing-md)] rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]"
        >
          {error}
        </p>
      )}

      {/* Sticky buy bar — the CTA is always within thumb reach (FR-3). */}
      <div className="glass safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--border)]">
        <div className="mx-auto flex max-w-screen-sm items-center gap-[var(--spacing-sm)] px-[var(--spacing-md)] py-[var(--spacing-sm)]">
          <div className="min-w-0">
            <div className="text-[length:var(--text-2xs)] text-[color:var(--faint)]">
              {isPhysical ? "Add to cart" : "Pay with Stars"}
            </div>
            <div className="tnum truncate text-[length:var(--text-md)] font-extrabold text-[color:var(--ink)]">
              {formatPrice({ price: unitPrice, currency: product.currency })}
            </div>
          </div>
          <button
            disabled={allOut || (!isPhysical && busy)}
            onClick={isPhysical ? (added ? () => router.push("/cart") : addToCart) : handlePay}
            className="btn-primary ml-auto h-12 flex-1 px-[var(--spacing-lg)] text-[length:var(--text-md)]"
          >
            {isPhysical && added ? "Go to cart →" : ctaLabel}
          </button>
        </div>
      </div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <section className="pt-[var(--spacing-md)]">
      <div className="skeleton aspect-square w-full rounded-[var(--radius-xl)] border border-[color:var(--border)]" />
      <div className="skeleton mt-[var(--spacing-lg)] h-7 w-2/3 rounded-[var(--radius-sm)]" />
      <div className="skeleton mt-[var(--spacing-sm)] h-5 w-1/3 rounded-[var(--radius-sm)]" />
      <div className="skeleton mt-[var(--spacing-md)] h-20 w-full rounded-[var(--radius-md)]" />
    </section>
  );
}
