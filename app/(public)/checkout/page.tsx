import Link from "next/link";
import type { Metadata } from "next";
import { CheckoutForm } from "@/components/forms/checkout-form";
import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { loadCart } from "@/lib/cart-server";
import { readState } from "@/lib/data";
import { addDays, localDate } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const [cart, settings] = await Promise.all([loadCart(), readState((s) => s.settings)]);
  if (cart.lines.length === 0)
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <h1 className="font-display text-5xl">Your cart is empty</h1>
        <Button asChild size="lg" className="mt-8 rounded-full"><Link href="/menu">Browse the menu</Link></Button>
      </div>
    );
  const lead = Math.max(...cart.lines.map((l) => (l as { leadTimeDays?: number }).leadTimeDays ?? settings.defaultLeadTimeDays));
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.1fr_0.9fr]">
      <div>
        <p className="eyebrow">Checkout</p>
        <h1 className="mt-2 font-display text-5xl">When and how</h1>
        <p className="mt-3 text-sm text-muted-foreground">The earliest date for this cart is based on the item that needs the most notice ({lead} days).</p>
        <div className="mt-8 border border-line bg-ivory p-5 sm:p-7">
          <CheckoutForm minDate={addDays(localDate(), lead)} deliveryEnabled={settings.deliveryEnabled} deliveryFee={formatCAD(settings.deliveryFeeCents)} />
        </div>
      </div>
      <aside aria-labelledby="summary" className="self-start md:sticky md:top-28">
        <h2 id="summary" className="font-display text-3xl">Your order</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {cart.lines.map((l) => (
            <li key={l.id} className="flex gap-4 py-4">
              <ProductImage image={l.image} tone={l.tone} label={l.name} tiers={1} sizes="64px" className="size-16 shrink-0" />
              <div className="flex-1 text-sm">
                <p className="font-semibold">{l.name}</p>
                <p className="text-muted-foreground">{l.variantLabel}{l.flavour ? ` · ${l.flavour}` : ""}{l.inscription ? ` · “${l.inscription}”` : ""}</p>
                <p className="text-muted-foreground">Qty {l.quantity}</p>
              </div>
              <p className="text-sm">{formatCAD(l.lineTotalCents)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-between font-semibold"><span>Subtotal</span><span>{formatCAD(cart.subtotalCents)}</span></div>
        <p className="mt-1 text-xs text-muted-foreground">{settings.taxLabel}, delivery and promotions are added on the next step.</p>
      </aside>
    </div>
  );
}
