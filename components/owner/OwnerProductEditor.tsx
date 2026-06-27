"use client";

import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { ProductImageManager, type ImageValue } from "./ProductImageManager";

export interface OwnerProduct {
  _id: string;
  name: string;
  description: string;
  type: "digital" | "physical";
  price: number;
  currency: string;
  isActive: boolean;
  coverImage: string | null;
  galleryImages: string[];
  coverUrl: string | null;
  galleryUrls: string[];
  digitalAsset: string | null;
  variants: { _id: string; name: string; priceDelta: number; inventory: number }[];
}

/**
 * Build the editor's working image state from a saved product's resolved urls.
 * Defensive against legacy/partial product shapes (e.g. a doc that predates the
 * cover/gallery schema, served by an older backend) — missing fields → no images,
 * never a crash.
 */
function initialImages(product: OwnerProduct | null): ImageValue {
  if (!product) return { cover: null, gallery: [] };
  const cover =
    product.coverImage && product.coverUrl
      ? { id: product.coverImage, url: product.coverUrl }
      : null;
  const ids = product.galleryImages ?? [];
  const urls = product.galleryUrls ?? [];
  const gallery = ids
    .map((id, i) => ({ id, url: urls[i] }))
    .filter((g): g is { id: string; url: string } => Boolean(g.url));
  return { cover, gallery };
}

/**
 * Product editor (page 5.2). Create mode (no product) or edit mode (existing product).
 * Photos upload to Convex File Storage via ProductImageManager (cover + gallery).
 * In edit mode, the VariantManager restocks inventory live (FR-2).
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
  const deleteUpload = useMutation(api.owner.deleteUpload);

  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [type, setType] = useState<"digital" | "physical">(product?.type ?? "physical");
  const [price, setPrice] = useState(String(product?.price ?? 50));
  const [currency, setCurrency] = useState(product?.currency ?? "XTR");
  const [inventory, setInventory] = useState("10");
  const [images, setImages] = useState<ImageValue>(() => initialImages(product));
  const [digitalAsset, setDigitalAsset] = useState(product?.digitalAsset ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Every blob uploaded in this editing session. On save we delete any that the
  // owner removed before persisting; on cancel we delete all of them (nothing saved).
  const sessionUploads = useRef<Set<string>>(new Set());

  const isDigital = (product?.type ?? type) === "digital";

  function currentImageIds(): Set<string> {
    const ids = new Set<string>();
    if (images.cover) ids.add(images.cover.id);
    for (const g of images.gallery) ids.add(g.id);
    return ids;
  }

  /** Delete session-uploaded blobs that aren't in `keep` (best-effort cleanup). */
  async function cleanupUploads(keep: Set<string>) {
    const orphans = [...sessionUploads.current].filter((id) => !keep.has(id));
    await Promise.allSettled(
      orphans.map((id) => deleteUpload({ token, storageId: id as Id<"_storage"> })),
    );
  }

  async function close() {
    // Cancelling persists nothing, so every session upload is an orphan.
    await cleanupUploads(new Set());
    onClose();
  }

  async function save() {
    setError(null);
    setBusy(true);
    try {
      const coverImage = (images.cover?.id ?? null) as Id<"_storage"> | null;
      const galleryImages = images.gallery.map((g) => g.id as Id<"_storage">);
      if (product) {
        await updateProduct({
          token,
          productId: product._id as Id<"products">,
          name,
          description,
          price: Number(price),
          digitalAsset: isDigital ? digitalAsset : undefined,
          coverImage,
          galleryImages,
        });
      } else {
        await createProduct({
          token,
          name,
          description,
          type,
          price: Number(price),
          currency,
          inventory: type === "physical" ? Number(inventory) : 999999,
          coverImage: coverImage ?? undefined,
          galleryImages,
          digitalAsset: type === "digital" && digitalAsset ? digitalAsset : undefined,
        });
      }
      await cleanupUploads(currentImageIds());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-[42rem] pb-[var(--spacing-3xl)] pt-[var(--spacing-md)]">
      <button
        onClick={close}
        className="flex items-center gap-1 text-[length:var(--text-sm)] font-semibold text-[color:var(--muted)] active:text-[color:var(--ink)]"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Catalog
      </button>
      <h1 className="mt-[var(--spacing-sm)] text-[length:var(--text-xl)] font-extrabold tracking-[-0.02em]">
        {product ? "Edit product" : "New product"}
      </h1>

      <div className="card mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-md)] p-[var(--spacing-md)]">
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
        </Field>
        <Field label="Description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="field resize-none px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-md)]" />
        </Field>

        {!product && (
          <Field label="Type">
            <div className="flex gap-[var(--spacing-xs)]">
              {(["physical", "digital"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={[
                    "flex-1 rounded-[var(--radius-md)] border px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold capitalize transition",
                    type === t
                      ? "border-transparent bg-[color:var(--accent)] text-[color:var(--accent-ink)]"
                      : "border-[color:var(--border)] bg-[color:var(--surface-2)] text-[color:var(--muted)]",
                  ].join(" ")}
                >
                  {t}
                  <span className="ml-1 text-[length:var(--text-2xs)] font-normal opacity-70">
                    {t === "physical" ? "· card" : "· Stars"}
                  </span>
                </button>
              ))}
            </div>
          </Field>
        )}

        <div className="flex gap-[var(--spacing-md)]">
          <Field label={currency === "XTR" ? "Price (Stars)" : "Price"}>
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
          </Field>
          {!product && (
            <Field label="Currency">
              <input value={currency} onChange={(e) => setCurrency(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
            </Field>
          )}
        </div>

        {isDigital && (
          <Field label="Digital asset URL (link/file delivered to the buyer)">
            <input value={digitalAsset} onChange={(e) => setDigitalAsset(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
          </Field>
        )}

        {!product && type === "physical" && (
          <Field label="Starting stock">
            <input inputMode="numeric" value={inventory} onChange={(e) => setInventory(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
          </Field>
        )}
        <div className="border-t border-[color:var(--border)] pt-[var(--spacing-md)]">
          <ProductImageManager
            token={token}
            value={images}
            onChange={setImages}
            onSessionUpload={(id) => sessionUploads.current.add(id)}
          />
        </div>

        <button onClick={save} disabled={busy || !name} className="btn-primary h-12 text-[length:var(--text-md)]">
          {busy ? "Saving…" : product ? "Save changes" : "Create product"}
        </button>
        {error && (
          <p role="alert" className="rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
            {error}
          </p>
        )}
      </div>

      {product && <VariantManager token={token} product={product} />}
    </section>
  );
}

/** Stock + variants. Each variant inventory is editable in place — this is how the owner restocks. */
function VariantManager({ token, product }: { token: string; product: OwnerProduct }) {
  const addVariant = useMutation(api.owner.addVariant);
  const [name, setName] = useState("");
  const [priceDelta, setPriceDelta] = useState("0");
  const [inventory, setInventory] = useState("0");
  const isDigital = product.type === "digital";

  return (
    <div className="mt-[var(--spacing-xl)]">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[length:var(--text-lg)] font-extrabold tracking-[-0.01em]">
          {isDigital ? "Variants" : "Stock & variants"}
        </h2>
        {!isDigital && (
          <span className="tnum text-[length:var(--text-xs)] font-semibold text-[color:var(--muted)]">
            {product.variants.reduce((s, v) => s + v.inventory, 0)} total units
          </span>
        )}
      </div>

      <ul className="mt-[var(--spacing-sm)] flex flex-col gap-[var(--spacing-sm)]">
        {product.variants.map((v) => (
          <VariantRow key={v._id} token={token} variant={v} currency={product.currency} digital={isDigital} />
        ))}
      </ul>

      <div className="card mt-[var(--spacing-md)] p-[var(--spacing-sm)]">
        <div className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">
          Add variant
        </div>
        <div className="mt-[var(--spacing-xs)] flex gap-[var(--spacing-xs)]">
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="field h-10 min-w-0 flex-1 px-[var(--spacing-sm)] text-[length:var(--text-sm)]" />
          <input placeholder="+price" inputMode="numeric" value={priceDelta} onChange={(e) => setPriceDelta(e.target.value)} className="field h-10 w-16 px-[var(--spacing-xs)] text-center text-[length:var(--text-sm)]" />
          <input placeholder="stock" inputMode="numeric" value={inventory} onChange={(e) => setInventory(e.target.value)} className="field h-10 w-16 px-[var(--spacing-xs)] text-center text-[length:var(--text-sm)]" />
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
              setPriceDelta("0");
              setInventory("0");
            }}
            className="btn-ghost shrink-0 px-[var(--spacing-md)] text-[length:var(--text-sm)]"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

function VariantRow({
  token,
  variant,
  currency,
  digital,
}: {
  token: string;
  variant: { _id: string; name: string; priceDelta: number; inventory: number };
  currency: string;
  digital: boolean;
}) {
  const updateVariant = useMutation(api.owner.updateVariant);
  const [qty, setQty] = useState(variant.inventory);
  const [saving, setSaving] = useState(false);
  const dirty = qty !== variant.inventory;
  const low = !digital && qty <= 5;

  function commit(next: number) {
    setQty(Math.max(0, Math.floor(next)));
  }

  async function persist() {
    if (!dirty) return;
    setSaving(true);
    try {
      await updateVariant({ token, variantId: variant._id as Id<"variants">, inventory: qty });
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="card flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-sm)]">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[length:var(--text-sm)] font-bold text-[color:var(--ink)]">{variant.name}</div>
        <div className="tnum mt-0.5 text-[length:var(--text-xs)] text-[color:var(--muted)]">
          {variant.priceDelta ? `+${variant.priceDelta} ${currency === "XTR" ? "⭐" : currency}` : "base price"}
          {!digital && (
            <span style={{ color: low ? "var(--warning)" : "var(--muted)" }}> · {qty} in stock</span>
          )}
        </div>
      </div>

      {digital ? (
        <span className="text-[length:var(--text-xs)] font-semibold text-[color:var(--faint)]">unlimited</span>
      ) : (
        <div className="flex items-center gap-[var(--spacing-xs)]">
          <div className="flex items-center gap-1 rounded-[var(--radius-full)] bg-[color:var(--surface-2)] p-1">
            <button aria-label="Decrease stock" onClick={() => commit(qty - 1)} className="grid h-7 w-7 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface)] text-[length:var(--text-md)] font-bold active:scale-90">−</button>
            <input
              inputMode="numeric"
              value={qty}
              onChange={(e) => commit(Number(e.target.value.replace(/\D/g, "")) || 0)}
              className="tnum w-9 bg-transparent text-center text-[length:var(--text-sm)] font-bold outline-none"
            />
            <button aria-label="Increase stock" onClick={() => commit(qty + 1)} className="grid h-7 w-7 place-items-center rounded-[var(--radius-full)] bg-[color:var(--surface)] text-[length:var(--text-md)] font-bold active:scale-90">+</button>
          </div>
          <button
            onClick={persist}
            disabled={!dirty || saving}
            className="btn-primary h-9 px-[var(--spacing-sm)] text-[length:var(--text-xs)] disabled:opacity-40"
          >
            {saving ? "…" : "Save"}
          </button>
        </div>
      )}
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-1 flex-col gap-[var(--spacing-2xs)]">
      <span className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">{label}</span>
      {children}
    </label>
  );
}
