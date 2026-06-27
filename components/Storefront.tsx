"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ProductCard } from "./ProductCard";

/**
 * Storefront (page 2.1) — hero + reactive product grid + substring search (FR-2/FR-4).
 * Reflects catalog changes live (activate/deactivate/price/stock) with no refresh.
 */
export function Storefront() {
  const [search, setSearch] = useState("");
  const shop = useQuery(api.products.shopInfo, {});
  const products = useQuery(api.products.listActive, { search: search || undefined });

  return (
    <div className="pb-[var(--spacing-3xl)]">
      <Hero name={shop?.name} count={shop?.productCount} />

      <div className="sticky top-14 z-20 -mx-[var(--spacing-md)] bg-[color:var(--bg)]/0 px-[var(--spacing-md)] pb-[var(--spacing-sm)] pt-[var(--spacing-xs)]">
        <SearchBar value={search} onChange={setSearch} />
      </div>

      <section className="pt-[var(--spacing-xs)]">
        {products === undefined ? (
          <Skeleton />
        ) : products.length === 0 ? (
          <Empty hasSearch={Boolean(search)} query={search} />
        ) : (
          <div className="grid grid-cols-2 gap-[var(--spacing-sm)]">
            {products.map((p, i) => (
              <div key={p._id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Hero({ name, count }: { name?: string; count?: number }) {
  return (
    <section className="relative pb-[var(--spacing-lg)] pt-[var(--spacing-xl)]">
      <span className="chip border border-[color:var(--border)] bg-[color:var(--surface)] px-[var(--spacing-sm)] py-1.5 text-[length:var(--text-2xs)] font-semibold text-[color:var(--muted)]">
        <span className="chip-dot" style={{ color: "var(--success)" }} />
        Open now · pay in seconds
      </span>

      <h1 className="mt-[var(--spacing-md)] text-balance text-[length:var(--text-3xl)] font-extrabold leading-[1.05] tracking-[-0.03em] text-[color:var(--ink)]">
        {name ?? "The store"},
        <br />
        <span className="text-[color:var(--muted)]">delivered instantly.</span>
      </h1>

      <p className="mt-[var(--spacing-sm)] max-w-[42ch] text-pretty text-[length:var(--text-sm)] leading-relaxed text-[color:var(--muted)]">
        A curated drop of digital goods and physical picks. Tap, pay with Stars or
        card, and track every order right here.
        {typeof count === "number" && count > 0 ? ` ${count} live now.` : ""}
      </p>
    </section>
  );
}

function SearchBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative block">
      <span className="pointer-events-none absolute left-[var(--spacing-sm)] top-1/2 -translate-y-1/2 text-[color:var(--faint)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
          <path d="M20 20l-3.2-3.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search products"
        className="field h-12 pl-[var(--spacing-2xl)] pr-[var(--spacing-md)] text-[length:var(--text-md)]"
      />
    </label>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-2 gap-[var(--spacing-sm)]">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="skeleton aspect-[3/4] rounded-[var(--radius-lg)] border border-[color:var(--border)]" />
      ))}
    </div>
  );
}

function Empty({ hasSearch, query }: { hasSearch: boolean; query: string }) {
  return (
    <div className="card mt-[var(--spacing-md)] flex flex-col items-center gap-[var(--spacing-xs)] px-[var(--spacing-lg)] py-[var(--spacing-2xl)] text-center">
      <span className="grid h-12 w-12 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface-2)] text-[color:var(--faint)]">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
          <path d="M20 20l-3.2-3.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <p className="text-[length:var(--text-sm)] font-semibold text-[color:var(--ink)]">
        {hasSearch ? "Nothing matches that" : "No products yet"}
      </p>
      <p className="max-w-[34ch] text-[length:var(--text-xs)] text-[color:var(--muted)]">
        {hasSearch ? (
          <>Try a different word than &ldquo;{query}&rdquo;.</>
        ) : (
          <>
            Run <code className="rounded bg-[color:var(--surface-2)] px-1 py-0.5">bun run seed:hello-store</code> to
            stock the shelves.
          </>
        )}
      </p>
    </div>
  );
}
