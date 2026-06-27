"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { OwnerProductEditor, type OwnerProduct } from "./OwnerProductEditor";

/** Owner catalog management (page 5.1) — list, live stock, toggle active, edit. */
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

  return (
    <section className="pt-[var(--spacing-lg)]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[length:var(--text-xl)] font-extrabold tracking-[-0.02em]">Catalog</h1>
          {products && (
            <p className="mt-0.5 text-[length:var(--text-xs)] text-[color:var(--muted)]">
              {products.filter((p) => p.isActive).length} live · {products.length} total
            </p>
          )}
        </div>
        <button
          onClick={() => setEditing("new")}
          className="btn-primary flex h-10 items-center gap-1 px-[var(--spacing-md)] text-[length:var(--text-sm)]"
        >
          <span className="text-[length:var(--text-md)] leading-none">+</span> New
        </button>
      </div>

      {products === undefined ? (
        <div className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton h-[72px] rounded-[var(--radius-lg)] border border-[color:var(--border)]" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="card mt-[var(--spacing-lg)] px-[var(--spacing-lg)] py-[var(--spacing-2xl)] text-center">
          <p className="text-[length:var(--text-sm)] font-semibold">No products yet</p>
          <p className="mt-1 text-[length:var(--text-xs)] text-[color:var(--muted)]">Add your first to open the shop.</p>
        </div>
      ) : (
        <ul className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
          {products.map((p) => {
            const stock = p.type === "physical" ? p.variants.reduce((s, v) => s + v.inventory, 0) : null;
            return (
              <li key={p._id} className="card flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-sm)]">
                <button onClick={() => setEditing(p)} className="min-w-0 flex-1 text-left">
                  <div className="flex items-center gap-[var(--spacing-xs)]">
                    <span className="truncate text-[length:var(--text-md)] font-bold text-[color:var(--ink)]">{p.name}</span>
                    {!p.isActive && (
                      <span className="shrink-0 rounded-[var(--radius-full)] bg-[color:var(--surface-2)] px-2 py-0.5 text-[length:var(--text-3xs)] font-bold uppercase tracking-wide text-[color:var(--faint)]">
                        Draft
                      </span>
                    )}
                  </div>
                  <div className="tnum mt-1 flex items-center gap-[var(--spacing-sm)] text-[length:var(--text-xs)] text-[color:var(--muted)]">
                    <span className="font-semibold capitalize">{p.type}</span>
                    <span>·</span>
                    <span className="font-semibold text-[color:var(--ink)]">
                      {p.currency === "XTR" ? `⭐ ${p.price}` : `${p.price} ${p.currency}`}
                    </span>
                    {stock !== null && <StockTag stock={stock} />}
                  </div>
                </button>
                <ActiveToggle
                  active={p.isActive}
                  onToggle={() => setActive({ token, productId: p._id as Id<"products">, isActive: !p.isActive })}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StockTag({ stock }: { stock: number }) {
  const tone = stock <= 0 ? "var(--faint)" : stock <= 5 ? "var(--warning)" : "var(--success)";
  const label = stock <= 0 ? "Sold out" : `${stock} in stock`;
  return (
    <span className="chip" style={{ color: tone }}>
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
