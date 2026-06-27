"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";

/** Shop settings — name, the receiving TON wallet (enables on-chain checkout), low-stock default. */
export function OwnerSettings({ token }: { token: string }) {
  const settings = useQuery(api.owner.shopSettings, { token });
  const update = useMutation(api.owner.updateSettings);

  const [name, setName] = useState("");
  const [tonWallet, setTonWallet] = useState("");
  const [lowStock, setLowStock] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setName(settings.name);
      setTonWallet(settings.tonWallet ?? "");
      setLowStock(settings.lowStockThreshold != null ? String(settings.lowStockThreshold) : "");
    }
  }, [settings]);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      await update({
        token,
        name: name.trim() || undefined,
        tonWallet: tonWallet.trim() || null,
        lowStockThreshold: lowStock.trim() ? Number(lowStock) : null,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  if (!settings) {
    return <div className="skeleton mx-auto h-64 w-full max-w-[42rem] rounded-[var(--radius-lg)]" />;
  }

  return (
    <div className="mx-auto w-full max-w-[42rem]">
      <div className="card flex flex-col gap-[var(--spacing-md)] p-[var(--spacing-md)]">
        <Field label="Shop name">
          <input value={name} onChange={(e) => setName(e.target.value)} className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
        </Field>

        <Field label="TON wallet address" hint="Where buyers send on-chain payments. The watcher monitors this address.">
          <input
            value={tonWallet}
            onChange={(e) => setTonWallet(e.target.value)}
            placeholder="EQ… or UQ…"
            className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-sm)]"
          />
        </Field>

        <Field label="Default low-stock alert" hint="Per-product threshold overrides this. Default 5.">
          <input inputMode="numeric" value={lowStock} onChange={(e) => setLowStock(e.target.value)} placeholder="5" className="field h-11 px-[var(--spacing-sm)] text-[length:var(--text-md)]" />
        </Field>

        <div className="rounded-[var(--radius-md)] bg-[color:var(--surface-2)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-xs)] text-[color:var(--muted)]">
          Currency: <span className="font-semibold text-[color:var(--ink)]">{settings.currency}</span> · Provider pack: <span className="font-semibold text-[color:var(--ink)]">{settings.providerPack}</span>
        </div>

        <button onClick={save} disabled={busy} className="btn-primary h-12 text-[length:var(--text-md)]">
          {busy ? "Saving…" : saved ? "Saved ✓" : "Save settings"}
        </button>
        {error && (
          <p role="alert" className="rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-[var(--spacing-2xs)]">
      <span className="text-[length:var(--text-xs)] font-semibold uppercase tracking-wide text-[color:var(--faint)]">{label}</span>
      {children}
      {hint && <span className="text-[length:var(--text-2xs)] text-[color:var(--faint)]">{hint}</span>}
    </label>
  );
}
