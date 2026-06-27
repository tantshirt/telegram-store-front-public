import Link from "next/link";

/**
 * ProductCard [[product-card]] — image · name · price · live-stock tile (FR-2).
 * Tapping opens product detail. Price shows the Stars glyph for XTR. Physical
 * goods surface live availability ("Only 2 left" / "Sold out"); digital goods
 * aren't stock-limited so they show no scarcity.
 */
export interface ProductCardData {
  _id: string;
  name: string;
  price: number;
  currency: string;
  type?: "digital" | "physical";
  image: string | null;
  stock?: number | null;
  compareAtPrice?: number | null;
  lowStockThreshold?: number | null;
}

/** Live-stock label + tone, shared with ProductDetail. `null` stock → not stock-limited. */
export function stockMeta(
  stock: number | null | undefined,
  lowThreshold = 5,
): { label: string; tone: "ok" | "low" | "out" } | null {
  if (stock === null || stock === undefined) return null;
  if (stock <= 0) return { label: "Sold out", tone: "out" };
  if (stock <= lowThreshold) return { label: `Only ${stock} left`, tone: "low" };
  return { label: "In stock", tone: "ok" };
}

const TONE_COLOR: Record<"ok" | "low" | "out", string> = {
  ok: "var(--success)",
  low: "var(--warning)",
  out: "var(--faint)",
};

export function ProductCard({ product }: { product: ProductCardData }) {
  const stock = stockMeta(product.stock, product.lowStockThreshold ?? 5);
  const soldOut = stock?.tone === "out";
  const hasCompare = product.compareAtPrice != null && product.compareAtPrice > product.price;

  return (
    <Link
      href={`/product/${product._id}`}
      className="group block overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-soft)] transition active:scale-[0.985]"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-[color:var(--surface-2)]">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image}
            alt={product.name}
            className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.04] ${
              soldOut ? "opacity-45 grayscale" : ""
            }`}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-[color:var(--faint)]">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="8.5" cy="9" r="1.5" fill="currentColor" />
              <path d="M21 16l-5-5L5 21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        )}
        {stock && (
          <span
            className="chip absolute left-2 top-2 px-2 py-1 text-[length:var(--text-2xs)] backdrop-blur-md"
            style={{
              color: TONE_COLOR[stock.tone],
              background: "color-mix(in oklch, var(--bg) 62%, transparent)",
            }}
          >
            <span className="chip-dot" />
            {stock.label}
          </span>
        )}
      </div>

      <div className="p-[var(--spacing-sm)]">
        <div className="truncate text-[length:var(--text-sm)] font-semibold tracking-[-0.01em] text-[color:var(--ink)]">
          {product.name}
        </div>
        <div className="mt-1 flex items-baseline gap-[var(--spacing-xs)]">
          <span className="tnum text-[length:var(--text-md)] font-extrabold text-[color:var(--ink)]">
            {formatPrice(product)}
          </span>
          {hasCompare && (
            <span className="tnum text-[length:var(--text-xs)] text-[color:var(--faint)] line-through">
              {formatPrice({ price: product.compareAtPrice!, currency: product.currency })}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

/** Minimal price formatting — Stars (XTR) get the ⭐ glyph; other currencies show the code. */
export function formatPrice({ price, currency }: { price: number; currency: string }): string {
  return currency === "XTR" ? `⭐ ${price.toLocaleString()}` : `${price.toLocaleString()} ${currency}`;
}
