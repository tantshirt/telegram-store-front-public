"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { OwnerLogin } from "./OwnerLogin";
import { OwnerShell } from "./OwnerShell";

/**
 * Owner dashboard shell (pages 4.1 → 5.x). Holds the owner-session token in
 * memory only (skeleton — replace with a hardened session/IdP for production,
 * §10.1) and passes it to owner functions. Shows the login gate until authenticated.
 */
export function OwnerApp() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const revoke = useMutation(api.owner.revokeOwnerSession);

  useEffect(() => {
    setReady(true);
  }, []);

  function onAuthed(t: string) {
    setToken(t);
  }
  function signOut() {
    if (token) void revoke({ token }).catch(() => {});
    setToken(null);
  }

  if (!ready) return null;
  if (!token) return <OwnerLogin onAuthed={onAuthed} />;
  return <OwnerShell token={token} onSignOut={signOut} />;
}
