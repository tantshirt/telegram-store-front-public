import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { CartProvider } from "@/lib/cart";
import { assertEnv } from "@/lib/env";

// Editorial type pairing (matches the storefront's reference theme):
// Instrument Sans for display/headings, Inter for body + UI.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const instrument = Instrument_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-instrument",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Telegram Store Front",
  description: "Open-source, self-hostable Telegram Mini App storefront skeleton.",
};

// Mobile-first WebView: cover the viewport, disable user zoom for app-like feel,
// and let safe-area insets be honored (NFR-6).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  assertEnv();
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${inter.variable} ${instrument.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Telegram WebApp bridge — required for Mini App APIs (theme, MainButton, invoice). */}
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body>
        <ConvexClientProvider>
          <CartProvider>{children}</CartProvider>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
