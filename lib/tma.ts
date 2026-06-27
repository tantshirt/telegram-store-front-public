/**
 * Telegram Mini App client helpers (FR-1).
 *
 * Reads the raw initData from the Telegram WebApp at runtime. The RAW string is
 * what gets sent to the backend for server-side HMAC validation — never trust
 * `initDataUnsafe` for anything security-relevant (NFR-3).
 *
 * Slice 1 will wire this to the `tma/auth` httpAction. For Slice 0 it only
 * exposes the raw initData + theme params so AppShell can theme the app.
 */

type ThemeParams = Record<string, string>;

export type InvoiceStatus = "paid" | "cancelled" | "failed" | "pending";

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: unknown;
  themeParams: ThemeParams;
  colorScheme: "light" | "dark";
  onEvent: (event: string, cb: () => void) => void;
  ready: () => void;
  expand: () => void;
  openInvoice: (url: string, callback: (status: InvoiceStatus) => void) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp ?? null;
}

/** Raw initData string for server-side validation. Empty outside Telegram. */
export function getInitDataRaw(): string {
  return getWebApp()?.initData ?? "";
}

/**
 * Adopt Telegram's light/dark *signal* — but not its colors.
 *
 * A premium storefront owns its palette; it can't inherit whatever theme the
 * user happens to run inside Telegram. So we read only `colorScheme` and flip
 * our own `data-theme` (the editorial tokens in globals.css do the rest). Outside
 * Telegram we keep the light editorial default set on <html>.
 */
export function applyTelegramTheme(): void {
  const wa = getWebApp();
  if (!wa) return;
  const scheme = wa.colorScheme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", scheme);
}

export interface AuthedUser {
  _id: string;
  telegramId: string;
  username?: string;
  firstName?: string;
}

export interface AuthResult {
  user: AuthedUser;
  expiresAt: number;
  token: string;
}

/**
 * Authenticate the current Mini App session (FR-1). Sends the RAW initData to the
 * Next proxy, which validates it server-side and sets an HttpOnly session cookie.
 * Throws with a user-facing message on failure (caller shows it in a Toast/Alert).
 */
export async function authenticate(): Promise<AuthResult> {
  const initDataRaw = getInitDataRaw();
  if (!initDataRaw) {
    throw new Error("This page only works inside Telegram — open it from your bot.");
  }
  const res = await fetch("/api/tma-auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initDataRaw }),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({ error: "Authentication failed." }))) as {
      error?: string;
    };
    throw new Error(error ?? "Authentication failed.");
  }
  return (await res.json()) as AuthResult;
}

/** Open the native Telegram Stars invoice and resolve with its terminal status (FR-8). */
export function openInvoice(url: string): Promise<InvoiceStatus> {
  const wa = getWebApp();
  if (!wa) return Promise.reject(new Error("Open this inside Telegram to pay."));
  return new Promise<InvoiceStatus>((resolve) => {
    wa.openInvoice(url, (status) => resolve(status));
  });
}
