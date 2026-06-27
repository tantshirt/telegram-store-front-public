"use client";

import { useEffect, useState } from "react";
import { authenticate, getInitDataRaw } from "./tma";

/**
 * Buyer session for the Mini App. On mount (inside Telegram) it silently validates
 * initData and obtains an in-memory session token. The token gates reactive buyer
 * queries like `orders.myOrders`. Outside Telegram there's no token — callers show
 * a sign-in hint.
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

    authenticate()
      .then((res) => {
        if (cancelled) return;
        setToken(res.token);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { token, loading, outsideTelegram };
}
