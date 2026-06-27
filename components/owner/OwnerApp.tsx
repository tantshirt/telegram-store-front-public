"use client";

import { useEffect, useState } from "react";
import { OwnerLogin } from "./OwnerLogin";
import { OwnerDashboard } from "./OwnerDashboard";

const TOKEN_KEY = "tsf_owner";

/**
 * Owner dashboard shell (pages 4.1 → 5.x). Holds the owner-session token in
 * sessionStorage (skeleton — replace with a hardened session/IdP for production, §10.1)
 * and passes it to owner functions. Shows the login gate until authenticated.
 */
export function OwnerApp() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setToken(sessionStorage.getItem(TOKEN_KEY));
    setReady(true);
  }, []);

  function onAuthed(t: string) {
    sessionStorage.setItem(TOKEN_KEY, t);
    setToken(t);
  }
  function signOut() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }

  if (!ready) return null;
  if (!token) return <OwnerLogin onAuthed={onAuthed} />;
  return <OwnerDashboard token={token} onSignOut={signOut} />;
}
