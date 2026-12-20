"use client";

// Cart drawer: pattern from vercel/commerce components/cart/modal.tsx, built on shadcn/ui Sheet.
import Link from "next/link";
import { useTransition } from "react";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Price } from "@/components/price";
import { PlaceholderArt } from "@/components/placeholder-art";
import { useCart } from "./cart-context";
import { setLineQuantity } from "./actions";
import { withLocale, type Locale } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

export function CartSheet({ locale, t }: { locale: Locale; t: Dictionary["cart"] }) {
  const { cart, update } = useCart();
  const [, start] = useTransition();
  const change = (lineId: string, delta: number, next: number) =>
    start(async () => {
      update(next <= 0 ? { type: "remove", lineId } : { type: "quantity", lineId, delta });
      await setLineQuantity(lineId, next);
    });
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="relative size-11 rounded-full bg-ivory lg:size-10" aria-label={cart.count === 1 ? t.openOne : fmt(t.open, { count: cart.count })}>
          <ShoppingBag className="size-5" />
          {cart.count > 0 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-rose text-[11px] font-semibold text-white">{cart.count}</span>}
        </Button>
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col bg-ivory sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl font-medium">{t.title}</SheetTitle>
          <SheetDescription>{t.description}</SheetDescription>
        </SheetHeader>
        {cart.lines.length === 0 ? (
          <div className="grid flex-1 place-items-center px-6 text-center text-muted-foreground">
            <div>
              <p>{t.empty}</p>
              <Button asChild variant="link"><Link href={withLocale(locale, "/menu")}>{t.browse}</Link></Button>
            </div>
          </div>
        ) : (
          <ul className="flex-1 divide-y overflow-y-auto px-4">
            {cart.lines.map((l) => (
              <li key={l.id} className="flex gap-3 py-4">
                <PlaceholderArt tone={l.tone} label={l.name} tiers={1} className="size-16 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <Link href={withLocale(locale, `/menu/${l.slug}`)} className="font-medium hover:underline">{l.name}</Link>
                  <p className="text-xs text-muted-foreground">{[l.variantLabel, l.flavour, l.inscription && `“${l.inscription}”`].filter(Boolean).join(" · ")}</p>
                  <div className="mt-2 flex items-center gap-1">
                    <Button variant="outline" size="icon" className="size-8" aria-label={fmt(t.decrease, { name: l.name })} onClick={() => change(l.id, -1, l.quantity - 1)}><Minus className="size-3" /></Button>
                    <span className="w-8 text-center text-sm" aria-live="polite">{l.quantity}</span>
                    <Button variant="outline" size="icon" className="size-8" aria-label={fmt(t.increase, { name: l.name })} onClick={() => change(l.id, 1, l.quantity + 1)}><Plus className="size-3" /></Button>
                    <Button variant="ghost" size="icon" className="ml-auto size-8" aria-label={fmt(t.remove, { name: l.name })} onClick={() => change(l.id, -l.quantity, 0)}><X className="size-4" /></Button>
                  </div>
                </div>
                <Price cents={l.lineTotalCents} locale={locale} className="text-sm font-medium" />
              </li>
            ))}
          </ul>
        )}
        {cart.lines.length > 0 && (
          <SheetFooter className="border-t">
            <div className="flex justify-between text-sm"><span>{t.subtotal}</span><Price cents={cart.subtotalCents} locale={locale} className="font-semibold" /></div>
            <p className="text-xs text-muted-foreground">{t.taxNote}</p>
            <Button asChild size="lg" className="rounded-full"><Link href={withLocale(locale, "/checkout")}>{t.checkout}</Link></Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
