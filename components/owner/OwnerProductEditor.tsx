"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

export interface OwnerProduct {
  _id: string;
  name: string;
  description: string;
  type: "digital" | "physical";
  price: number;
  currency: string;
  isActive: boolean;
  images: string[];
  digitalAsset: string | null;
  variants: { _id: string; name: string; priceDelta: number; inventory: number }[];
}

/**
 * Product editor (page 5.2). Create mode (no product) or edit mode (existing product).
 * Images are added by URL in v1; presigned R2 upload is a later enhancement.
 */
export function OwnerProductEditor({
  token,
  product,
  onClose,
}: {
  token: string;
  product: OwnerProduct | null;
  onClose: () => void;
}) {
  const createProduct = useMutation(api.owner.createProduct);
  const updateProduct = useMutation(api.owner.updateProduct);

  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [type, setType] = useState<"digital" | "physical">(product?.type ?? "digital");
  const [price, setPrice] = useState(String(product?.price ?? 50));
  const [currency, setCurrency] = useState(product?.currency ?? "XTR");
  const [inventory, setInventory] = useState("999999");
  const [imageUrl, setImageUrl] = useState("");
  const [digitalAsset, setDigitalAsset] = useState(product?.digitalAsset ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDigital = (product?.type ?? type) === "digital";

  async function save() {
    setError(null);
    setBusy(true);
    try {
      if (product) {
        await updateProduct({
          token,
          productId: product._id as Id<"products">,
          name,
          description,
          price: Number(price),
          digitalAsset: isDigital ? digitalAsset : undefined,
        });
      } else {
        await createProduct({
          token,
          name,
          description,
          type,
          price: Number(price),
          currency,
          inventory: Number(inventory),
          imageUrl: imageUrl || undefined,
          digitalAsset: type === "digital" && digitalAsset ? digitalAsset : undefined,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="py-[var(--spacing-lg)]">
      <button onClick={onClose} className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
        ← Back
      </button>
      <h1 className="mt-[var(--spacing-sm)] text-[length:var(--text-xl)] font-semibold">
        {product ? "Edit product" : "New product"}
      </h1>

      <div className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-md)]">
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputCls} />
        </Field>

        {!product && (
          <Field label="Type">
            <select value={type} onChange={(e) => setType(e.target.value as "digital" | "physical")} className={inputCls}>
              <option value="digital">Digital (Stars)</option>
              <option value="physical">Physical (Card)</option>
            </select>
          </Field>
        )}

        <div className="flex gap-[var(--spacing-md)]">
          <Field label="Price">
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} />
          </Field>
          {!product && (
            <Field label="Currency">
              <input value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls} />
            </Field>
          )}
        </div>

        {isDigital && (
          <Field label="Digital asset URL (link/file delivered to the buyer)">
            <input value={digitalAsset} onChange={(e) => setDigitalAsset(e.target.value)} className={inputCls} />
          </Field>
        )}

        {!product && (
          <>
            <Field label="Inventory (Standard variant)">
              <input inputMode="numeric" value={inventory} onChange={(e) => setInventory(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Image URL (optional)">
              <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className={inputCls} />
            </Field>
          </>
        )}

        <button
          onClick={save}
          disabled={busy || !name}
          className="h-11 rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)] disabled:opacity-50"
        >
          {busy ? "Saving…" : product ? "Save changes" : "Create product"}
        </button>
        {error && (
          <p role="alert" className="text-[length:var(--text-sm)] text-[color:var(--color-error)]">
            {error}
          </p>
        )}
      </div>

      {product && <VariantManager token={token} product={product} />}
    </section>
  );
}

function VariantManager({ token, product }: { token: string; product: OwnerProduct }) {
  const addVariant = useMutation(api.owner.addVariant);
  const [name, setName] = useState("");
  const [priceDelta, setPriceDelta] = useState("0");
  const [inventory, setInventory] = useState("0");

  return (
    <div className="mt-[var(--spacing-2xl)]">
      <h2 className="text-[length:var(--text-lg)] font-semibold">Variants</h2>
      <ul className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)]">
        {product.variants.map((v) => (
          <li key={v._id} className="flex justify-between py-[var(--spacing-2xs)]">
            <span>{v.name}</span>
            <span className="text-[color:var(--tg-hint)]">+{v.priceDelta} · stock {v.inventory}</span>
          </li>
        ))}
      </ul>
      <div className="mt-[var(--spacing-md)] flex gap-[var(--spacing-xs)]">
        <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        <input placeholder="+price" inputMode="numeric" value={priceDelta} onChange={(e) => setPriceDelta(e.target.value)} className={inputCls} />
        <input placeholder="stock" inputMode="numeric" value={inventory} onChange={(e) => setInventory(e.target.value)} className={inputCls} />
        <button
          onClick={async () => {
            if (!name) return;
            await addVariant({
              token,
              productId: product._id as Id<"products">,
              name,
              priceDelta: Number(priceDelta),
              inventory: Number(inventory),
            });
            setName("");
          }}
          className="shrink-0 rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] text-[length:var(--text-sm)]"
        >
          Add
        </button>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] py-[var(--spacing-2xs)] text-[length:var(--text-md)] outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-1 flex-col gap-[var(--spacing-2xs)]">
      <span className="text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">{label}</span>
      {children}
    </label>
  );
}
