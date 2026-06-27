"use client";

import { useRef, useState, type ReactNode } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { ProductImageManager, type ImageValue } from "./ProductImageManager";
import { Select, Segmented } from "../ui/Select";

export interface OwnerProduct {
  _id: string;
  name: string;
  description: string;
  type: "digital" | "physical";
  price: number;
  currency: string;
  isActive: boolean;
  sku: string | null;
  compareAtPrice: number | null;
  lowStockThreshold: number | null;
  coverImage: string | null;
  galleryImages: string[];
  coverUrl: string | null;
  galleryUrls: string[];
  digitalAsset: string | null;
  variants: { _id: string; name: string; priceDelta: number; inventory: number }[];
}

/** Plain-English currency derived from the rail: digital → Telegram Stars, physical → TON. */
function currencyFor(type: "digital" | "physical"): string {
  return type === "digital" ? "XTR" : "TON";
}
function currencyLabel(currency: string): string {
  return currency === "XTR" ? "Stars" : currency;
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
  const setProductActive = useMutation(api.owner.setProductActive);
  const deleteUpload = useMutation(api.owner.deleteUpload);

  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [type, setType] = useState<"digital" | "physical">(product?.type ?? "physical");
  const [price, setPrice] = useState(String(product?.price ?? ""));
  const [compareAt, setCompareAt] = useState(product?.compareAtPrice != null ? String(product.compareAtPrice) : "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [inventory, setInventory] = useState("10");
  const [lowStock, setLowStock] = useState(product?.lowStockThreshold != null ? String(product.lowStockThreshold) : "");
  const [images, setImages] = useState<ImageValue>(() => initialImages(product));
  const [digitalAsset, setDigitalAsset] = useState(product?.digitalAsset ?? "");
  const [active, setActive] = useState(product?.isActive ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = product?.currency ?? currencyFor(type);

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

  const priceNum = Number(price);
  const compareNum = compareAt.trim() ? Number(compareAt) : null;
  const lowStockNum = lowStock.trim() ? Number(lowStock) : null;
  const valid =
    name.trim().length > 0 &&
    priceNum > 0 &&
    (compareNum === null || compareNum > priceNum);

  async function save() {
    setError(null);
    if (!valid) {
      setError(priceNum > 0 ? "Compare-at price must be higher than the price." : "Add a name and a price above 0.");
      return;
    }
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
          price: priceNum,
          sku: sku.trim() || undefined,
          compareAtPrice: compareNum,
          lowStockThreshold: lowStockNum,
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
          price: priceNum,
          currency: currencyFor(type),
          inventory: type === "physical" ? Number(inventory) : 999999,
          sku: sku.trim() || undefined,
          compareAtPrice: compareNum ?? undefined,
          lowStockThreshold: lowStockNum ?? undefined,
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

  async function toggleActive(next: boolean) {
    if (!product) return;
    setActive(next);
    await setProductActive({ token, productId: product._id as Id<"products">, isActive: next });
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
      <div className="mt-[var(--spacing-sm)] flex items-start justify-between gap-[var(--spacing-md)]">
        <h1 className="text-[length:var(--text-xl)] font-extrabold tracking-[-0.02em]">
          {product ? "Edit product" : "New product"}
        </h1>
        {product && (
          <div className="w-40 shrink-0">
            <Segmented
              value={active ? "active" : "draft"}
              onChange={(v) => toggleActive(v === "active")}
              options={[
                { value: "draft", label: "Draft" },
                { value: "active", label: "Live" },
              ]}
            />
          </div>
        )}
      </div>

      {/* Details */}
      <Section title="Details" hint="What buyers see on the product page.">
        <Field label="Name" hint="Keep it short and specific.">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aurora Tee" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
        </Field>
        <Field label="Description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Materials, fit, what's included…" className="field resize-none px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-md)]" />
        </Field>
        {!product && (
          <Field label="Type" hint={type === "digital" ? "Delivered instantly after payment — paid with Telegram Stars." : "Shipped to the buyer — paid on-chain with TON."}>
            <Select
              value={type}
              onChange={(e) => setType(e.target.value as "digital" | "physical")}
              options={[
                { value: "physical", label: "Physical — shipped (TON)" },
                { value: "digital", label: "Digital — delivered instantly (Stars)" },
              ]}
            />
          </Field>
        )}
      </Section>

      {/* Media */}
      <Section title="Media" hint="A cover photo and a few gallery shots. First impressions sell.">
        <ProductImageManager
          token={token}
          value={images}
          onChange={setImages}
          onSessionUpload={(id) => sessionUploads.current.add(id)}
        />
      </Section>

      {/* Pricing */}
      <Section title="Pricing">
        <div className="flex gap-[var(--spacing-md)]">
          <Field label={`Price (${currencyLabel(currency)})`} hint={currency === "XTR" ? "In Telegram Stars." : "In TON."}>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
          </Field>
          <Field label="Compare-at" hint="Optional — shows a strike-through 'was' price.">
            <input inputMode="decimal" value={compareAt} onChange={(e) => setCompareAt(e.target.value)} placeholder="—" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
          </Field>
        </div>
      </Section>

      {/* Inventory */}
      <Section title="Inventory">
        <Field label="SKU" hint="Optional — your internal product code.">
          <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="e.g. TEE-BLK-M" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
        </Field>
        <div className="flex gap-[var(--spacing-md)]">
          {!product && type === "physical" && (
            <Field label="Starting stock">
              <input inputMode="numeric" value={inventory} onChange={(e) => setInventory(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
            </Field>
          )}
          {type === "physical" && (
            <Field label="Low-stock alert" hint="Warn when stock hits this. Default 5.">
              <input inputMode="numeric" value={lowStock} onChange={(e) => setLowStock(e.target.value)} placeholder="5" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
            </Field>
          )}
        </div>
      </Section>

      {/* Delivery */}
      {isDigital ? (
        <Section title="Delivery" hint="The link or file the buyer receives the moment they pay.">
          <Field label="Digital asset URL">
            <input value={digitalAsset} onChange={(e) => setDigitalAsset(e.target.value)} placeholder="https://…" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
          </Field>
        </Section>
      ) : (
        <Section title="Delivery" hint="Buyers enter a shipping address at checkout; you dispatch from Fulfillment.">
          <p className="text-[length:var(--text-sm)] text-[color:var(--muted)]">Shipped goods — no setup needed here.</p>
        </Section>
      )}

      <div className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-sm)]">
        <button onClick={save} disabled={busy || !valid} className="btn-primary h-12 text-[length:var(--text-md)]">
          {busy ? "Saving…" : product ? "Save changes" : "Create product"}
        </button>
        {error && (
          <p role="alert" className="rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
            {error}
          </p>
        )}
        {!product && (
          <p className="text-center text-[length:var(--text-xs)] text-[color:var(--faint)]">
            New products start as a Draft. Flip to Live when you&rsquo;re ready to sell.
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

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="card mt-[var(--spacing-md)] flex flex-col gap-[var(--spacing-md)] p-[var(--spacing-md)]">
      <div>
        <h2 className="text-[length:var(--text-md)] font-extrabold tracking-[-0.01em]">{title}</h2>
        {hint && <p className="mt-0.5 text-[length:var(--text-xs)] text-[color:var(--muted)]">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-1 flex-col gap-[var(--spacing-2xs)]">
      <span className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">{label}</span>
      {children}
      {hint && <span className="text-[length:var(--text-2xs)] text-[color:var(--faint)]">{hint}</span>}
    </label>
  );
}
