"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { OwnerProductEditor, type OwnerProduct } from "./OwnerProductEditor";

/** Owner catalog management (page 5.1) — list, toggle active (reactive to storefront), edit. */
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
    <section className="py-[var(--spacing-lg)]">
      <div className="flex items-center justify-between">
        <h1 className="text-[length:var(--text-xl)] font-semibold">Catalog</h1>
        <button
          onClick={() => setEditing("new")}
          className="rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] px-[var(--spacing-md)] py-[var(--spacing-2xs)] text-[length:var(--text-sm)] font-semibold text-[color:var(--tg-accent-text)]"
        >
          + New
        </button>
      </div>

      {products === undefined ? (
        <p className="mt-[var(--spacing-lg)] text-[color:var(--tg-hint)]">Loading…</p>
      ) : products.length === 0 ? (
        <p className="mt-[var(--spacing-2xl)] text-center text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
          No products yet — add your first.
        </p>
      ) : (
        <ul className="mt-[var(--spacing-lg)] divide-y divide-[color:var(--tg-secondary-bg)]">
          {products.map((p) => (
            <li key={p._id} className="flex items-center justify-between py-[var(--spacing-md)]">
              <button onClick={() => setEditing(p)} className="text-left">
                <div className="text-[length:var(--text-md)] font-medium">{p.name}</div>
                <div className="text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
                  {p.type} · {p.currency === "XTR" ? `⭐ ${p.price}` : `${p.price} ${p.currency}`}
                </div>
              </button>
              <ActiveToggle
                active={p.isActive}
                onToggle={() => setActive({ token, productId: p._id as Id<"products">, isActive: !p.isActive })}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ActiveToggle({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={active}
      onClick={onToggle}
      className={[
        "relative h-7 w-12 rounded-[var(--radius-full)] transition-colors",
        active ? "bg-[color:var(--tg-accent)]" : "bg-[color:var(--tg-secondary-bg)]",
      ].join(" ")}
    >
      <span
        className={[
          "absolute top-1 h-5 w-5 rounded-[var(--radius-full)] bg-white transition-all",
          active ? "left-6" : "left-1",
        ].join(" ")}
      />
    </button>
  );
}
