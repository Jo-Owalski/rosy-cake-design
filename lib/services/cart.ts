import type { DataStore as Store } from "@/lib/db/store";
import type { Locale } from "@/lib/i18n/config";
import { flavourLabel, localizeProduct } from "@/lib/i18n/content";
import type { Cart, DbState } from "@/lib/db/types";
import { DomainError, newId } from "./common";

/**
 * Server-side cart (pattern from vercel/commerce components/cart: cart id in a cookie,
 * cart lines on the server, optimistic UI on the client). Prices are never stored in the
 * cart; they are computed from the catalogue at checkout.
 */
export function getCart(s: Readonly<DbState>, id: string | undefined): Cart | null {
  return id ? (s.carts.find((c) => c.id === id) ?? null) : null;
}

export async function addToCart(store: Store, cartId: string | undefined, line: { productId: string; variantId: string; quantity: number; flavour?: string | null; inscription?: string | null }) {
  return store.tx((s) => {
    const product = s.products.find((p) => p.id === line.productId && p.published && p.pricing === "fixed");
    if (!product || !product.variants.some((v) => v.id === line.variantId)) throw new DomainError("This item is not available.");
    if (line.flavour && !product.flavours.includes(line.flavour)) throw new DomainError("Choose a valid flavour.");
    if (line.inscription && (!product.allowsInscription || line.inscription.length > 60)) throw new DomainError("Invalid inscription.");
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw new DomainError("Invalid quantity.");
    let cart = cartId ? s.carts.find((c) => c.id === cartId) : undefined;
    if (!cart) {
      cart = { id: newId("cart"), lines: [], updatedAt: new Date().toISOString() };
      s.carts.push(cart);
    }
    const same = cart.lines.find((l) => l.productId === line.productId && l.variantId === line.variantId && l.flavour === (line.flavour ?? null) && l.inscription === (line.inscription ?? null));
    if (same) same.quantity = Math.min(20, same.quantity + line.quantity);
    else if (cart.lines.length >= 20) throw new DomainError("Your cart is full.");
    else cart.lines.push({ id: newId("cl"), productId: line.productId, variantId: line.variantId, quantity: line.quantity, flavour: line.flavour ?? null, inscription: line.inscription?.trim() || null });
    cart.updatedAt = new Date().toISOString();
    // Housekeeping: drop carts idle for 30 days.
    const cutoff = Date.now() - 30 * 86_400_000;
    s.carts = s.carts.filter((c) => new Date(c.updatedAt).getTime() > cutoff);
    return cart.id;
  });
}

export async function updateCartLine(store: Store, cartId: string, lineId: string, quantity: number) {
  return store.tx((s) => {
    const cart = s.carts.find((c) => c.id === cartId);
    if (!cart) return;
    if (quantity <= 0) cart.lines = cart.lines.filter((l) => l.id !== lineId);
    else {
      const l = cart.lines.find((x) => x.id === lineId);
      if (l) l.quantity = Math.min(20, Math.max(1, Math.trunc(quantity)));
    }
    cart.updatedAt = new Date().toISOString();
  });
}

export async function clearCart(store: Store, cartId: string) {
  return store.tx((s) => void (s.carts = s.carts.filter((c) => c.id !== cartId)));
}

/** Cart view with current prices (display only; checkout re-prices on the server). */
/** Display view of the cart. Text is localized for display only; stored lines keep English values. */
export function cartView(s: Readonly<DbState>, cart: Cart | null, locale: Locale = "en") {
  const lines = (cart?.lines ?? []).flatMap((l) => {
    const raw = s.products.find((x) => x.id === l.productId);
    if (!raw) return [];
    const p = localizeProduct(raw, locale);
    const v = p.variants.find((x) => x.id === l.variantId);
    if (!v) return [];
    return [{ ...l, flavour: flavourLabel(raw, l.flavour, locale), name: p.name, slug: p.slug, variantLabel: v.label, unitPriceCents: v.priceCents, lineTotalCents: v.priceCents * l.quantity, tone: p.placeholderTone, image: p.images[0] ?? null, leadTimeDays: p.leadTimeDays ?? s.settings.defaultLeadTimeDays }];
  });
  return { id: cart?.id ?? null, lines, subtotalCents: lines.reduce((n, l) => n + l.lineTotalCents, 0), count: lines.reduce((n, l) => n + l.quantity, 0) };
}
