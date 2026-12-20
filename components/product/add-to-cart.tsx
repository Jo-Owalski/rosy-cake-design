"use client";

// Adapted from vercel/commerce components/cart/add-to-cart.tsx (MIT): a form bound to a
// server action with useActionState. The cart is re-read from the server after adding.
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { addItem } from "@/components/cart/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSelectedVariant, VariantSelector } from "./variant-selector";
import type { Locale } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

type Variant = { id: string; label: string; servings: string; priceCents: number };
export const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function AddToCart({ product, locale, t }: { product: { id: string; name: string; variants: Variant[]; flavours: string[]; flavourLabels: string[]; allowsInscription: boolean }; locale: Locale; t: Dictionary["product"] }) {
  const [message, action, pending] = useActionState(addItem, undefined);
  const variant = useSelectedVariant(product.variants);
  useEffect(() => {
    if (message === "added") toast.success(fmt(t.added, { name: product.name }));
    else if (message) toast.error(message);
  }, [message, product.name, t.added]);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="variantId" value={variant.id} />
      <input type="hidden" name="locale" value={locale} />
      <VariantSelector variants={product.variants} locale={locale} label={t.size} />
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        {product.flavours.length > 0 && (
          <div className="grid gap-2">
            <Label htmlFor="flavour">{t.flavour}</Label>
            <select id="flavour" name="flavour" className={selectClass}>
              {product.flavours.map((f, i) => <option key={f} value={f}>{product.flavourLabels[i] ?? f}</option>)}
            </select>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="quantity">{t.quantity}</Label>
          <Input id="quantity" name="quantity" type="number" min={1} max={20} defaultValue={1} />
        </div>
      </div>
      {product.allowsInscription && (
        <div className="grid gap-2">
          <Label htmlFor="inscription">{t.inscription} <span className="font-normal text-muted-foreground">{t.optional}</span></Label>
          <Input id="inscription" name="inscription" maxLength={60} placeholder={t.inscriptionPlaceholder} />
        </div>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full rounded-full">
        {pending ? t.adding : t.addToCart}
      </Button>
    </form>
  );
}
