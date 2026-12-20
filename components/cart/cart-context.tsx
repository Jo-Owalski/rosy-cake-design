"use client";

// Adapted from vercel/commerce components/cart/cart-context.tsx (MIT): server cart
// promise + useOptimistic for instant quantity updates. Shopify types replaced.
import { createContext, use, useContext, useOptimistic, type ReactNode } from "react";
import type { CartView } from "./types";

type Action = { type: "quantity"; lineId: string; delta: number } | { type: "remove"; lineId: string };

const CartContext = createContext<{ cartPromise: Promise<CartView> } | undefined>(undefined);

function reducer(cart: CartView, action: Action): CartView {
  const lines = cart.lines
    .map((l) => {
      if (l.id !== action.lineId) return l;
      if (action.type === "remove") return null;
      const quantity = l.quantity + action.delta;
      return quantity <= 0 ? null : { ...l, quantity, lineTotalCents: l.unitPriceCents * quantity };
    })
    .filter((l): l is CartView["lines"][number] => l !== null);
  return { ...cart, lines, subtotalCents: lines.reduce((n, l) => n + l.lineTotalCents, 0), count: lines.reduce((n, l) => n + l.quantity, 0) };
}

export function CartProvider({ children, cartPromise }: { children: ReactNode; cartPromise: Promise<CartView> }) {
  return <CartContext.Provider value={{ cartPromise }}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  const initial = use(ctx.cartPromise);
  const [cart, update] = useOptimistic(initial, reducer);
  return { cart, update };
}
