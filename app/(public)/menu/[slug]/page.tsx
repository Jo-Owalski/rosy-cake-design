import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { PlaceholderArt } from "@/components/PlaceholderArt";
import { OrderForm } from "@/components/OrderForm";
import { readState } from "@/lib/data";
import { addDays, localDate } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await readState((s) => s.products.find((x) => x.slug === slug && x.published));
  return p ? { title: p.name, description: p.summary } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { product, settings } = await readState((s) => ({ product: s.products.find((p) => p.slug === slug && p.published), settings: s.settings }));
  if (!product) notFound();
  if (product.pricing === "quote") redirect(product.category === "catering" ? "/custom?type=catering" : "/custom");
  const lead = product.leadTimeDays ?? settings.defaultLeadTimeDays;
  const minDate = addDays(localDate(), lead);
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:grid-cols-2 md:py-14">
      <div className="md:sticky md:top-28 self-start">
        <PlaceholderArt tone={product.placeholderTone} label={product.name} tiers={product.category === "cupcakes" ? 1 : 3} className="aspect-[4/5] rounded-[2rem]" />
      </div>
      <div>
        <p className="eyebrow">{product.category === "cupcakes" ? "Cupcakes" : "Celebration cake"}</p>
        <h1 className="mt-2 font-display text-5xl">{product.name}</h1>
        <p className="mt-3 text-xl">from {formatCAD(Math.min(...product.variants.map((v) => v.priceCents)))}</p>
        <p className="mt-5 text-muted">{product.description}</p>
        <p className="mt-4 text-sm"><span className="font-semibold">Allergens:</span> {product.allergenNote} We cannot guarantee any item is allergen-free.</p>
        <p className="mt-1 text-sm"><span className="font-semibold">Notice:</span> at least {lead} days. Closed days are not bookable.</p>
        <div className="mt-8 rounded-2xl border border-line bg-ivory p-5 sm:p-7">
          <OrderForm
            product={{ id: product.id, variants: product.variants, flavours: product.flavours, allowsInscription: product.allowsInscription }}
            minDate={minDate}
            deliveryEnabled={settings.deliveryEnabled}
            deliveryFee={formatCAD(settings.deliveryFeeCents)}
            depositPct={(product.depositBps ?? settings.defaultDepositBps) / 100}
          />
        </div>
      </div>
    </div>
  );
}
