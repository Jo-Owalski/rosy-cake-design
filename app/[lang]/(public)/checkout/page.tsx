import Link from "next/link";
import type { Metadata } from "next";
import { CheckoutForm } from "@/components/forms/checkout-form";
import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { loadCart } from "@/lib/cart-server";
import { readState } from "@/lib/data";
import { addDays, localDate } from "@/lib/domain/dates";
import { withLocale } from "@/lib/i18n/config";
import { localizeSettings } from "@/lib/i18n/content";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).meta.checkout, robots: { index: false } };
}

export default async function CheckoutPage() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const money = (c: number) => formatMoney(c, locale);
  const [cart, settings] = await Promise.all([loadCart(locale), readState((s) => localizeSettings(s.settings, locale))]);
  if (cart.lines.length === 0)
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <h1 className="font-display text-5xl">{t.checkout.emptyTitle}</h1>
        <Button asChild size="lg" className="mt-8 rounded-full"><Link href={withLocale(locale, "/menu")}>{t.cart.browse}</Link></Button>
      </div>
    );
  const lead = Math.max(...cart.lines.map((l) => (l as { leadTimeDays?: number }).leadTimeDays ?? settings.defaultLeadTimeDays));
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.1fr_0.9fr]">
      <div>
        <p className="eyebrow">{t.checkout.eyebrow}</p>
        <h1 className="mt-2 font-display text-5xl">{t.checkout.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{fmt(t.checkout.leadNote, { days: lead })}</p>
        <div className="mt-8 border border-line bg-ivory p-5 sm:p-7">
          <CheckoutForm t={t.checkout} common={t.common} minDate={addDays(localDate(), lead)} deliveryEnabled={settings.deliveryEnabled} deliveryFee={money(settings.deliveryFeeCents)} />
        </div>
      </div>
      <aside aria-labelledby="summary" className="self-start md:sticky md:top-28">
        <h2 id="summary" className="font-display text-3xl">{t.checkout.summary}</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {cart.lines.map((l) => (
            <li key={l.id} className="flex gap-4 py-4">
              <ProductImage image={l.image} tone={l.tone} label={l.name} tiers={1} sizes="64px" className="size-16 shrink-0" />
              <div className="flex-1 text-sm">
                <p className="font-semibold">{l.name}</p>
                <p className="text-muted-foreground">{l.variantLabel}{l.flavour ? ` · ${l.flavour}` : ""}{l.inscription ? ` · “${l.inscription}”` : ""}</p>
                <p className="text-muted-foreground">{fmt(t.checkout.qty, { n: l.quantity })}</p>
              </div>
              <p className="text-sm">{money(l.lineTotalCents)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-between font-semibold"><span>{t.checkout.subtotal}</span><span>{money(cart.subtotalCents)}</span></div>
        <p className="mt-1 text-xs text-muted-foreground">{fmt(t.checkout.nextStep, { tax: settings.taxLabel })}</p>
      </aside>
    </div>
  );
}
