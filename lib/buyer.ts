"use client";

import { useEffect, useState } from "react";
import { authenticate, getInitDataRaw } from "./tma";

const BUYER_TOKEN_KEY = "tsf_buyer";

/**
 * Buyer session for the Mini App. On mount (inside Telegram) it silently validates
 * initData and obtains a session token, cached in sessionStorage and reused so we
 * don't re-auth on every navigation. The token gates reactive buyer queries like
 * `orders.myOrders`. Outside Telegram there's no token — callers show a sign-in hint.
 */
export function useBuyerSession(): { token: string | null; loading: boolean; outsideTelegram: boolean } {
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [outsideTelegram, setOutsideTelegram] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!getInitDataRaw()) {
      setOutsideTelegram(true);
      setLoading(false);
      return;
    }

    const cached = sessionStorage.getItem(BUYER_TOKEN_KEY);
    if (cached) {
      setToken(cached);
      setLoading(false);
      return;
    }

    authenticate()
      .then((res) => {
        if (cancelled) return;
        sessionStorage.setItem(BUYER_TOKEN_KEY, res.token);
        setToken(res.token);
      })
      .catch(() => {
        if (!cancelled) sessionStorage.removeItem(BUYER_TOKEN_KEY);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { token, loading, outsideTelegram };
}
