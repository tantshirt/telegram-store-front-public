"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ProductCard } from "./ProductCard";

/**
 * Storefront (page 2.1) — reactive product grid + substring search (FR-2/FR-4).
 * Reflects catalog changes live (activate/deactivate/price) with no refresh.
 */
export function Storefront() {
  const [search, setSearch] = useState("");
  const products = useQuery(api.products.listActive, { search: search || undefined });

  return (
    <section className="py-[var(--spacing-lg)]">
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search products"
        className="mb-[var(--spacing-lg)] h-11 w-full rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] text-[length:var(--text-md)] outline-none"
      />

      {products === undefined ? (
        <Skeleton />
      ) : products.length === 0 ? (
        <Empty hasSearch={Boolean(search)} query={search} />
      ) : (
        <div className="grid grid-cols-2 gap-[var(--spacing-md)]">
          {products.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-2 gap-[var(--spacing-md)]">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="aspect-[3/4] animate-pulse rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)]"
        />
      ))}
    </div>
  );
}

function Empty({ hasSearch, query }: { hasSearch: boolean; query: string }) {
  return (
    <p className="py-[var(--spacing-2xl)] text-center text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
      {hasSearch ? (
        <>No products match &ldquo;{query}&rdquo;.</>
      ) : (
        <>This shop has no products yet — run <code>bun run seed:hello-store</code>.</>
      )}
    </p>
  );
}
