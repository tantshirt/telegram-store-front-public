"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { OwnerProductEditor, type OwnerProduct } from "./OwnerProductEditor";

/** Owner catalog management (page 5.1) — desktop data table, live stock, toggle active, edit. */
export function OwnerCatalog({ token }: { token: string }) {
  const products = useQuery(api.owner.listProducts, { token });
  const setActive = useMutation(api.owner.setProductActive);
  const [editing, setEditing] = useState<OwnerProduct | "new" | null>(null);

  if (editing) {
    return (
      <OwnerProductEditor
        token={token}
        product={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
      />
    );
  }

  const liveCount = products?.filter((p) => p.isActive).length ?? 0;

  return (
    <section>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[length:var(--text-sm)] text-[color:var(--muted)]">
            {products ? (
              <>
                <span className="font-semibold text-[color:var(--ink)]">{liveCount}</span> live ·{" "}
                <span className="tnum">{products.length}</span> total
              </>
            ) : (
              "Loading catalog…"
            )}
          </p>
        </div>
        <button
          onClick={() => setEditing("new")}
          className="btn-primary flex h-10 items-center gap-1 px-[var(--spacing-md)] text-[length:var(--text-sm)]"
        >
          <span className="text-[length:var(--text-md)] leading-none">+</span> New product
        </button>
      </div>

      {products === undefined ? (
        <div className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-[72px] rounded-[var(--radius-lg)] border border-[color:var(--border)]" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="card mt-[var(--spacing-lg)] px-[var(--spacing-lg)] py-[var(--spacing-3xl)] text-center">
          <p className="text-[length:var(--text-md)] font-semibold">No products yet</p>
          <p className="mt-1 text-[length:var(--text-sm)] text-[color:var(--muted)]">
            Add your first product — with photos — to open the shop.
          </p>
          <button onClick={() => setEditing("new")} className="btn-primary mx-auto mt-[var(--spacing-md)] h-10 px-[var(--spacing-lg)] text-[length:var(--text-sm)]">
            Create a product
          </button>
        </div>
      ) : (
        <div className="mt-[var(--spacing-lg)]">
          {/* Table header — desktop only */}
          <div className="hidden grid-cols-[64px_minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_88px] gap-[var(--spacing-md)] px-[var(--spacing-sm)] pb-[var(--spacing-xs)] text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)] lg:grid">
            <span />
            <span>Product</span>
            <span>Type</span>
            <span>Price</span>
            <span>Stock</span>
            <span className="text-right">Live</span>
          </div>

          <ul className="flex flex-col gap-[var(--spacing-sm)] lg:gap-0">
            {products.map((p) => {
              const stock = p.type === "physical" ? p.variants.reduce((s, v) => s + v.inventory, 0) : null;
              return (
                <li
                  key={p._id}
                  className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-[var(--spacing-sm)] rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] p-[var(--spacing-sm)] shadow-[var(--shadow-soft)] lg:grid-cols-[64px_minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_88px] lg:gap-[var(--spacing-md)] lg:rounded-none lg:border-0 lg:border-b lg:border-[color:var(--border)] lg:bg-transparent lg:shadow-none"
                >
                  <Thumb url={p.coverUrl} alt={p.name} />

                  <button onClick={() => setEditing(p)} className="min-w-0 text-left">
                    <span className="flex items-center gap-[var(--spacing-xs)]">
                      <span className="truncate text-[length:var(--text-md)] font-bold text-[color:var(--ink)]">{p.name}</span>
                      {!p.isActive && (
                        <span className="shrink-0 rounded-[var(--radius-full)] bg-[color:var(--surface-2)] px-2 py-0.5 text-[length:var(--text-3xs)] font-bold uppercase tracking-wide text-[color:var(--faint)]">
                          Draft
                        </span>
                      )}
                    </span>
                    {/* meta line — mobile only (desktop has columns) */}
                    <span className="tnum mt-1 flex items-center gap-[var(--spacing-sm)] text-[length:var(--text-xs)] text-[color:var(--muted)] lg:hidden">
                      <span className="font-semibold capitalize">{p.type}</span>
                      <span>·</span>
                      <span className="font-semibold text-[color:var(--ink)]">{priceLabel(p.price, p.currency)}</span>
                      {stock !== null && <StockTag stock={stock} lowThreshold={p.lowStockThreshold ?? 5} />}
                    </span>
                  </button>

                  <span className="hidden text-[length:var(--text-sm)] font-semibold capitalize text-[color:var(--muted)] lg:block">{p.type}</span>
                  <span className="tnum hidden text-[length:var(--text-sm)] font-semibold text-[color:var(--ink)] lg:block">{priceLabel(p.price, p.currency)}</span>
                  <span className="hidden lg:block">{stock !== null ? <StockTag stock={stock} lowThreshold={p.lowStockThreshold ?? 5} /> : <span className="text-[length:var(--text-xs)] text-[color:var(--faint)]">—</span>}</span>

                  <span className="flex justify-end">
                    <ActiveToggle
                      active={p.isActive}
                      onToggle={() => setActive({ token, productId: p._id as Id<"products">, isActive: !p.isActive })}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function priceLabel(price: number, currency: string) {
  return currency === "XTR" ? `⭐ ${price}` : `${price} ${currency}`;
}

function Thumb({ url, alt }: { url: string | null; alt: string }) {
  return (
    <div className="aspect-square h-14 w-14 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-2)]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="grid h-full w-full place-items-center text-[color:var(--faint)]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3 16l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="8.5" cy="9" r="1.4" fill="currentColor" />
          </svg>
        </div>
      )}
    </div>
  );
}

function StockTag({ stock, lowThreshold = 5 }: { stock: number; lowThreshold?: number }) {
  const tone = stock <= 0 ? "var(--faint)" : stock <= lowThreshold ? "var(--warning)" : "var(--success)";
  const label = stock <= 0 ? "Sold out" : `${stock} in stock`;
  return (
    <span className="chip text-[length:var(--text-xs)]" style={{ color: tone }}>
      <span className="chip-dot" />
      {label}
    </span>
  );
}

function ActiveToggle({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={active}
      aria-label={active ? "Deactivate product" : "Activate product"}
      onClick={onToggle}
      className={[
        "relative h-7 w-12 shrink-0 rounded-[var(--radius-full)] transition-colors",
        active ? "bg-[color:var(--accent)]" : "bg-[color:var(--surface-2)] border border-[color:var(--border)]",
      ].join(" ")}
    >
      <span
        className={[
          "absolute top-1 h-5 w-5 rounded-[var(--radius-full)] shadow-sm transition-all duration-200",
          active ? "left-6 bg-[color:var(--accent-ink)]" : "left-1 bg-[color:var(--faint)]",
        ].join(" ")}
      />
    </button>
  );
}
