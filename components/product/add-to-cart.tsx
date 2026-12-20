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

type Variant = { id: string; label: string; servings: string; priceCents: number };
export const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function AddToCart({ product }: { product: { id: string; name: string; variants: Variant[]; flavours: string[]; allowsInscription: boolean } }) {
  const [message, action, pending] = useActionState(addItem, undefined);
  const variant = useSelectedVariant(product.variants);
  useEffect(() => {
    if (message === "added") toast.success(`${product.name} added to your cart`);
    else if (message) toast.error(message);
  }, [message, product.name]);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="variantId" value={variant.id} />
      <VariantSelector variants={product.variants} />
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        {product.flavours.length > 0 && (
          <div className="grid gap-2">
            <Label htmlFor="flavour">Flavour</Label>
            <select id="flavour" name="flavour" className={selectClass}>
              {product.flavours.map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="quantity">Quantity</Label>
          <Input id="quantity" name="quantity" type="number" min={1} max={20} defaultValue={1} />
        </div>
      </div>
      {product.allowsInscription && (
        <div className="grid gap-2">
          <Label htmlFor="inscription">Inscription <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="inscription" name="inscription" maxLength={60} placeholder="Happy birthday, Mia" />
        </div>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full rounded-full">
        {pending ? "Adding…" : "Add to cart"}
      </Button>
    </form>
  );
}
