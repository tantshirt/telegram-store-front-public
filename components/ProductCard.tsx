import Link from "next/link";

/**
 * ProductCard [[product-card]] — image · name · price tile (FR-2).
 * Tapping opens product detail. Price shown with the Stars glyph for XTR.
 */
export interface ProductCardData {
  _id: string;
  name: string;
  price: number;
  currency: string;
  image: string | null;
}

export function ProductCard({ product }: { product: ProductCardData }) {
  return (
    <Link
      href={`/product/${product._id}`}
      className="block rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] p-[var(--spacing-sm)] active:opacity-80"
    >
      <div className="aspect-square w-full overflow-hidden rounded-[var(--radius-sm)] bg-[color:var(--tg-bg)]">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.image} alt={product.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[length:var(--text-2xs)] text-[color:var(--tg-hint)]">
            no image
          </div>
        )}
      </div>
      <div className="mt-[var(--spacing-xs)] text-[length:var(--text-md)] font-medium">
        {product.name}
      </div>
      <div className="text-[length:var(--text-md)] font-semibold">{formatPrice(product)}</div>
    </Link>
  );
}

/** Minimal price formatting — Stars (XTR) get the ⭐ glyph; other currencies show the code. */
export function formatPrice({ price, currency }: { price: number; currency: string }): string {
  return currency === "XTR" ? `⭐ ${price}` : `${price} ${currency}`;
}
