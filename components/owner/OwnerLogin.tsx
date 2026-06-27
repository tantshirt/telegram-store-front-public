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
    <section className="flex min-h-[80dvh] flex-col justify-center py-[var(--spacing-xl)]">
      <div className="flex flex-col items-center text-center">
        <span className="grid h-14 w-14 place-items-center rounded-[var(--radius-lg)] bg-[image:linear-gradient(140deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-ink)] shadow-[0_12px_28px_-12px_var(--accent-glow)]">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
        <h1 className="mt-[var(--spacing-md)] text-[length:var(--text-xl)] font-extrabold tracking-[-0.02em]">Owner sign-in</h1>
        <p className="mt-1 text-[length:var(--text-sm)] text-[color:var(--muted)]">Passcode + authenticator code.</p>
      </div>

      <form onSubmit={submit} className="card mt-[var(--spacing-lg)] flex flex-col gap-[var(--spacing-md)] p-[var(--spacing-md)]">
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="Passcode"
          autoComplete="off"
          className="field h-12 px-[var(--spacing-sm)] text-[length:var(--text-md)]"
        />
        <input
          inputMode="numeric"
          value={totp}
          onChange={(e) => setTotp(e.target.value)}
          placeholder="6-digit code"
          autoComplete="one-time-code"
          className="field tnum h-12 px-[var(--spacing-sm)] text-[length:var(--text-md)] tracking-[0.3em]"
        />
        <button type="submit" disabled={busy || !passcode || !totp} className="btn-primary h-12 text-[length:var(--text-md)]">
          {busy ? "Checking…" : "Unlock dashboard"}
        </button>
        {error && (
          <p role="alert" className="rounded-[var(--radius-md)] bg-[color:var(--danger-soft)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] text-[color:var(--danger)]">
            {error}
          </p>
        )}
      </form>

      <p className="mt-[var(--spacing-lg)] text-center text-[length:var(--text-xs)] text-[color:var(--faint)]">
        Skeleton auth — replace with a hardened identity provider before taking real money.
      </p>
    </section>
  );
}
