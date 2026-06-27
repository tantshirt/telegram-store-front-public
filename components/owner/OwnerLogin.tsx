"use client";

import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "@convex/_generated/api";

/** Owner sign-in (page 4.1) — passcode + TOTP. Skeleton auth (§10.1). */
export function OwnerLogin({ onAuthed }: { onAuthed: (token: string) => void }) {
  const login = useAction(api.owner.login);
  const [passcode, setPasscode] = useState("");
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { token } = await login({ passcode, totp });
      onAuthed(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="py-[var(--spacing-xl)]">
      <h1 className="text-[length:var(--text-xl)] font-semibold">Owner sign-in</h1>
      <form onSubmit={submit} className="mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-md)]">
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="Passcode"
          autoComplete="off"
          className="h-11 rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] text-[length:var(--text-md)] outline-none"
        />
        <input
          inputMode="numeric"
          value={totp}
          onChange={(e) => setTotp(e.target.value)}
          placeholder="6-digit code"
          autoComplete="one-time-code"
          className="h-11 rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] text-[length:var(--text-md)] outline-none"
        />
        <button
          type="submit"
          disabled={busy || !passcode || !totp}
          className="h-11 rounded-[var(--radius-md)] bg-[color:var(--tg-accent)] text-[length:var(--text-md)] font-semibold text-[color:var(--tg-accent-text)] disabled:opacity-50"
        >
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--color-error)]">
          {error}
        </p>
      )}

      <p className="mt-[var(--spacing-xl)] text-[length:var(--text-xs)] text-[color:var(--tg-hint)]">
        Skeleton auth — replace with a hardened identity provider before taking real money.
      </p>
    </section>
  );
}
