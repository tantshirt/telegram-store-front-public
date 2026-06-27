"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Client-side cart (v1). Physical goods only — which structurally enforces single-rail
 * (FR-6): digital goods check out directly via Stars, never through this cart. A
 * server-side cart table is reserved in the schema for a future version.
 */
export interface CartItem {
  productId: string;
  variantId: string;
  name: string;
  unitPrice: number;
  currency: string;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  add: (item: CartItem) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  subtotal: number;
  count: number;
}

const CartContext = createContext<CartContextValue | null>(null);
const KEY = "tsf_cart";
const MAX_QUANTITY = 99;

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const raw = sessionStorage.getItem(KEY);
    if (raw) {
      try {
        setItems(JSON.parse(raw) as CartItem[]);
      } catch {
        /* ignore corrupt cart */
      }
    }
  }, []);

  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  function add(item: CartItem) {
    setItems((prev) => {
      const existing = prev.find((p) => p.variantId === item.variantId);
      if (existing) {
        return prev.map((p) =>
          p.variantId === item.variantId ? { ...p, quantity: Math.min(MAX_QUANTITY, p.quantity + item.quantity) } : p,
        );
      }
      return [...prev, { ...item, quantity: clampQuantity(item.quantity) }];
    });
  }

  function setQty(variantId: string, qty: number) {
    setItems((prev) =>
      qty <= 0
        ? prev.filter((p) => p.variantId !== variantId)
        : prev.map((p) => (p.variantId === variantId ? { ...p, quantity: clampQuantity(qty) } : p)),
    );
  }

  const remove = (variantId: string) => setItems((prev) => prev.filter((p) => p.variantId !== variantId));
  const clear = () => setItems([]);

  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const count = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <CartContext.Provider value={{ items, add, setQty, remove, clear, subtotal, count }}>
      {children}
    </CartContext.Provider>
  );
}

function clampQuantity(qty: number): number {
  return Math.max(1, Math.min(MAX_QUANTITY, Math.floor(qty)));
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
