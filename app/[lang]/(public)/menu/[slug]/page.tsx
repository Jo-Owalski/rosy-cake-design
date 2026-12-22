import { notFound, redirect } from "next/navigation";
import { breadcrumbJsonLd, pageMetadata, productDescription, productJsonLd } from "@/lib/seo";
import { localizeSettings } from "@/lib/i18n/content";
import type { Metadata } from "next";
import { Gallery } from "@/components/product/gallery";
import { AddToCart } from "@/components/product/add-to-cart";
import { readState } from "@/lib/data";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { withLocale } from "@/lib/i18n/config";
import { localizeProduct } from "@/lib/i18n/content";
import { fmt, formatMoney, formatPercentBps } from "@/lib/i18n/format";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const found = await publicCatalogue.getProductBySlug(slug);
  const raw = found?.published ? found : null;
  if (!raw) return {};
  const p = localizeProduct(raw, locale);
  const [t, place] = await Promise.all([getDictionary(locale), readState((s) => localizeSettings(s.settings, locale).serviceArea)]);
  const description = productDescription(p, { from: (price) => fmt(t.common.from, { price }), notice: (days) => (days === 1 ? t.menu.noticeOne : fmt(t.menu.notice, { days })), formatPrice: (c) => formatMoney(c, locale), place });
  return pageMetadata(locale, `/menu/${p.slug}`, p.name, description, p.images[0] ? [{ url: p.images[0].src, alt: p.images[0].alt }] : undefined);
}

// Product detail page pattern from vercel/commerce app/product/[handle] (MIT):
// gallery + description + variant selector + add to cart, plus Product JSON-LD.
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const catalogue = publicCatalogue;
  const [found, categories, settings] = await Promise.all([catalogue.getProductBySlug(slug), catalogue.listCategories(), readState((s) => s.settings)]);
  const raw = found?.published ? found : null;
  const service = categories.find((c) => c.slug === raw?.category)?.service;
  if (!raw) notFound();
  const product = localizeProduct(raw, locale);
  if (product.pricing === "quote") redirect(withLocale(locale, service === "catering" ? "/custom?type=catering" : "/custom"));
  const lead = product.leadTimeDays ?? settings.defaultLeadTimeDays;
  const prices = product.variants.map((v) => v.priceCents);
  const jsonLd = [
    productJsonLd(locale, product, settings.brand.name),
    breadcrumbJsonLd(locale, [{ name: t.nav.home, path: "/" }, { name: t.nav.menu, path: "/menu" }, { name: product.name, path: `/menu/${product.slug}` }]),
  ];
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:grid-cols-2 md:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="self-start md:sticky md:top-28">
        <Gallery images={product.images.map((i) => ({ src: i.src, alt: i.alt }))} tone={product.placeholderTone} label={product.name} tiers={product.category === "cupcakes" ? 1 : 3} t={{ photos: t.product.photos, showPhoto: t.product.showPhoto, enlarge: t.product.enlarge, close: t.product.closePhotos, previous: t.product.previousPhoto, next: t.product.nextPhoto, photoOf: t.product.photoOf }} />
      </div>
      <div>
        <p className="eyebrow">{product.category === "cupcakes" ? t.product.cupcakes : t.product.cake}</p>
        <h1 className="mt-2 font-display text-5xl">{product.name}</h1>
        <p className="mt-3 text-xl">{fmt(t.common.from, { price: formatMoney(Math.min(...prices), locale) })}</p>
        <p className="mt-5 text-muted-foreground">{product.description}</p>
        <p className="mt-4 text-sm"><span className="font-semibold">{t.product.allergens}</span> {product.allergenNote} {t.product.noGuarantee}</p>
        <p className="mt-1 text-sm font-semibold">{lead === 1 ? t.product.noticeBodyOne : fmt(t.product.noticeBody, { days: lead })}</p>
        <div className="mt-8 border border-line bg-ivory p-5 sm:p-7">
          <AddToCart locale={locale} t={t.product} product={{ id: product.id, name: product.name, variants: product.variants, flavours: product.flavours, flavourLabels: product.flavourLabels, allowsInscription: product.allowsInscription }} />
          <p className="mt-3 text-center text-xs text-muted-foreground">{fmt(t.product.depositNote, { pct: formatPercentBps(product.depositBps ?? settings.defaultDepositBps, locale) })}</p>
        </div>
      </div>
    </div>
  );
}
