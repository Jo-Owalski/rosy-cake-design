import Link from "next/link";
import { WhatsAppLogo } from "@/components/brand/whatsapp-logo";
import type { Metadata } from "next";
import { bakeryJsonLd, pageMetadata } from "@/lib/seo";
import { ProductImage } from "@/components/product-image";
import { PlaceholderArt } from "@/components/placeholder-art";
import { SectionBackground } from "@/components/section-background";
import { Button } from "@/components/ui/button";
import { readState } from "@/lib/data";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { whatsappLink } from "@/lib/domain/phone";
import { withLocale } from "@/lib/i18n/config";
import { localizeCategory, localizeProduct, localizeSettings } from "@/lib/i18n/content";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { getDictionary, getLocale } from "@/lib/i18n/server";

/** Pastel fills that cycle through the category index (text stays dark for contrast). */
const CANDY = ["bg-candy-pink", "bg-candy-mint", "bg-candy-lemon", "bg-candy-lavender"];
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return { ...pageMetadata(locale, "/", t.meta.title, t.meta.description), title: { absolute: t.meta.title } };
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const L = (path: string) => withLocale(locale, path);
  const catalogue = publicCatalogue;
  const [settings, products, allCategories] = await Promise.all([readState((s) => localizeSettings(s.settings, locale)), catalogue.listProducts(), catalogue.listCategories()]);
  const featured = products.filter((p) => p.published && p.featured).map((p) => localizeProduct(p, locale));
  const categories = allCategories.filter((c) => c.published).map((c) => localizeCategory(c, locale));
  const jsonLd = bakeryJsonLd(locale, settings, t.meta.description);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {/* Hero: editorial split, logo shown at its natural proportions (never stretched). */}
      <div className="relative isolate">
      <SectionBackground section="hero" priority overlay="bg-bone/90 md:bg-transparent md:bg-linear-to-r md:from-bone/95 md:via-bone/90 md:to-bone/55" />
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.1fr_0.9fr] md:pt-16">
        <div>
          <p className="eyebrow rise">{settings.hero.eyebrow}</p>
          <h1 className="rise rise-2 mt-4 font-display text-[2.6rem] leading-[1.08] sm:text-6xl md:text-7xl">{settings.hero.title}</h1>
          <p className="rise rise-3 mt-6 max-w-md text-lg text-muted-foreground">{settings.hero.body}</p>
          <div className="rise rise-3 mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full"><Link href={L("/menu")}>{t.home.browse}</Link></Button>
            <Button asChild size="lg" variant="outline" className="rounded-full border-ink/30 bg-transparent"><Link href={L("/custom")}>{t.home.requestCustom}</Link></Button>
          </div>
        </div>
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt={fmt(t.home.logoAlt, { name: settings.brand.name })} width={520} height={520} className="mx-auto aspect-square w-full max-w-[420px] bg-ivory object-contain p-6 shadow-[0_30px_60px_-30px_rgba(187,34,88,0.30)]" />
          <span className="absolute -bottom-4 left-6 bg-sage px-4 py-2 text-sm text-ivory">{t.home.bakedInCalgary}</span>
        </div>
      </section>
      </div>

      {/* Category index: a typographic list rather than another grid of cards. */}
      <nav aria-label={t.home.shopByCategory} className="border-y border-line bg-ivory">
        {/* Equal tiles that fill the whole band: 2 per row on phones (an odd last tile spans the row), one row from md. */}
        <ul className="grid grid-cols-2 gap-px bg-line md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
          {categories.map((c, i) => (
            <li key={c.id} className="flex [&:last-child:nth-child(odd)]:col-span-2 md:[&:last-child:nth-child(odd)]:col-span-1">
              <Link href={L(c.service === "standard" ? `/menu?category=${c.slug}` : `/custom${c.service === "catering" ? "?type=catering" : ""}`)} className={`group flex min-h-24 w-full flex-col justify-center px-4 py-5 transition-colors hover:brightness-95 md:min-h-28 md:px-6 ${CANDY[i % CANDY.length]}`}>
                <span className="font-display text-xl leading-tight group-hover:text-rose md:text-2xl">{c.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{c.service === "standard" ? t.home.orderOnline : t.home.byQuote}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="py-16" aria-labelledby="featured">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{t.home.orderOnline}</p>
              <h2 id="featured" className="mt-2 font-display text-4xl md:text-5xl">{t.home.featuredTitle}</h2>
            </div>
            <Link href={L("/menu")} className="hidden text-sm underline underline-offset-4 sm:inline">{t.home.seeEverything}</Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-10 md:grid-cols-12 md:gap-8">
            {featured.map((p, i) => (
              <Link key={p.id} href={L(`/menu/${p.slug}`)} className={`group block ${i === 0 ? "col-span-2 md:col-span-6 md:row-span-2" : "md:col-span-6 lg:col-span-3"}`}>
                <ProductImage image={p.images[0]} tone={p.placeholderTone} label={p.name} sizes={i === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"} priority={i === 0} className={i === 0 ? "aspect-[4/5] md:aspect-auto md:h-[520px]" : "aspect-[4/5]"} />
                <div className="mt-2 flex flex-col gap-0.5 sm:mt-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                  <h3 className="font-display text-lg leading-tight transition-colors group-hover:text-rose sm:text-2xl">{p.name}</h3>
                  <span className="whitespace-nowrap text-sm text-muted-foreground">{fmt(t.common.from, { price: formatMoney(Math.min(...p.variants.map((v) => v.priceCents)), locale) })}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground sm:line-clamp-none sm:text-base">{p.summary}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-2 md:items-center" aria-labelledby="custom">
        <PlaceholderArt tone="brass" label={t.home.customArt} className="order-last aspect-[5/4] md:order-first" />
        <div>
          <p className="eyebrow">{t.home.customEyebrow}</p>
          <h2 id="custom" className="mt-2 font-display text-4xl md:text-5xl">{t.home.customTitle}</h2>
          <p className="mt-5 text-muted-foreground">{t.home.customBody}</p>
          <Button asChild size="lg" className="mt-7 rounded-full"><Link href={L("/custom")}>{t.home.customCta}</Link></Button>
        </div>
      </section>

      <section className="relative isolate bg-sage text-ivory" aria-labelledby="catering">
        <SectionBackground section="catering" overlay="bg-sage/90" />
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="eyebrow !text-ivory">{t.home.cateringEyebrow}</p>
            <h2 id="catering" className="mt-2 font-display text-4xl md:text-5xl">{t.home.cateringTitle}</h2>
            <p className="mt-4 max-w-xl text-ivory">{t.home.cateringBody}</p>
          </div>
          <Button asChild size="lg" variant="secondary" className="rounded-full bg-ivory text-ink hover:bg-bone"><Link href={L("/custom?type=catering")}>{t.home.cateringCta}</Link></Button>
        </div>
      </section>

      <div className="relative isolate">
      <SectionBackground section="process" overlay="bg-bone/90" />
      <section className="mx-auto max-w-6xl px-5 py-20" aria-labelledby="process">
        <p className="eyebrow">{t.home.processEyebrow}</p>
        <h2 id="process" className="mt-2 font-display text-4xl md:text-5xl">{t.home.processTitle}</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-4">
          {t.home.steps.map(({ title, body }, i) => (
            <li key={title} className="border-t border-ink/20 pt-4">
              <span className="font-display text-5xl text-rose">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-2 font-semibold">{title}</h3>
              <p className="mt-1 text-base text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>
      </div>

      <section className="relative isolate bg-chocolate text-ivory" aria-labelledby="contact">
        <SectionBackground section="contact" overlay="bg-chocolate/88" />
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-2">
          <div>
            <p className="eyebrow !text-brass">{t.home.contactEyebrow}</p>
            <h2 id="contact" className="mt-2 font-display text-4xl">{t.home.contactTitle}</h2>
            <p className="mt-4 text-ivory">{t.home.contactBody}</p>
          </div>
          <dl className="grid gap-4 self-center text-sm">
            <div><dt className="font-semibold">{t.common.email}</dt><dd><a className="underline underline-offset-4" href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a></dd></div>
            <div><dt className="font-semibold">{t.common.phoneContact}</dt><dd>{settings.contactPhone}</dd></div>
            {settings.whatsappBusinessE164 && <div><dt className="font-semibold">WhatsApp</dt><dd><a className="inline-flex items-center gap-2 underline underline-offset-4" href={whatsappLink(settings.whatsappBusinessE164)} target="_blank" rel="noopener noreferrer"><WhatsAppLogo className="size-5" />{t.common.whatsappUs}</a></dd></div>}
            <div><dt className="font-semibold">{t.home.serviceArea}</dt><dd>{settings.serviceArea}</dd></div>
          </dl>
        </div>
      </section>
    </>
  );
}
