import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Gallery } from "@/components/product/gallery";
import { AddToCart } from "@/components/product/add-to-cart";
import { readState } from "@/lib/data";
import { formatCAD } from "@/lib/domain/money";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await readState((s) => s.products.find((x) => x.slug === slug && x.published));
  if (!p) return {};
  return { title: p.name, description: p.summary, openGraph: p.images[0] ? { images: [{ url: p.images[0].src, alt: p.images[0].alt }] } : undefined };
}

// Product detail page pattern from vercel/commerce app/product/[handle] (MIT):
// gallery + description + variant selector + add to cart, plus Product JSON-LD.
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { product, settings, service } = await readState((s) => {
    const product = s.products.find((p) => p.slug === slug && p.published);
    return { product, settings: s.settings, service: s.categories.find((c) => c.slug === product?.category)?.service };
  });
  if (!product) notFound();
  if (product.pricing === "quote") redirect(service === "catering" ? "/custom?type=catering" : "/custom");
  const lead = product.leadTimeDays ?? settings.defaultLeadTimeDays;
  const prices = product.variants.map((v) => v.priceCents);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary,
    image: product.images.map((i) => i.src),
    offers: { "@type": "AggregateOffer", priceCurrency: "CAD", lowPrice: (Math.min(...prices) / 100).toFixed(2), highPrice: (Math.max(...prices) / 100).toFixed(2), offerCount: prices.length },
  };
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:grid-cols-2 md:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="self-start md:sticky md:top-28">
        <Gallery images={product.images.map((i) => ({ src: i.src, alt: i.alt }))} tone={product.placeholderTone} label={product.name} tiers={product.category === "cupcakes" ? 1 : 3} />
      </div>
      <div>
        <p className="eyebrow">{product.category === "cupcakes" ? "Cupcakes" : "Celebration cake"}</p>
        <h1 className="mt-2 font-display text-5xl">{product.name}</h1>
        <p className="mt-3 text-xl">from {formatCAD(Math.min(...prices))}</p>
        <p className="mt-5 text-muted-foreground">{product.description}</p>
        <p className="mt-4 text-sm"><span className="font-semibold">Allergens:</span> {product.allergenNote} We cannot guarantee any item is allergen-free.</p>
        <p className="mt-1 text-sm"><span className="font-semibold">Notice:</span> at least {lead} days. You choose the date at checkout.</p>
        <div className="mt-8 border border-line bg-ivory p-5 sm:p-7">
          <AddToCart product={{ id: product.id, name: product.name, variants: product.variants, flavours: product.flavours, allowsInscription: product.allowsInscription }} />
          <p className="mt-3 text-center text-xs text-muted-foreground">A {(product.depositBps ?? settings.defaultDepositBps) / 100}% deposit holds your date. Tax and deposit are confirmed at checkout.</p>
        </div>
      </div>
    </div>
  );
}
