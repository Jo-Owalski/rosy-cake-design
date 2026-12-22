import Link from "next/link";
import { readState } from "@/lib/data";
import { menuItemListJsonLd } from "@/lib/seo";
import type { Metadata } from "next";
import { ProductImage } from "@/components/product-image";
import { Input } from "@/components/ui/input";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { withLocale } from "@/lib/i18n/config";
import { localizeCategory, localizeProduct } from "@/lib/i18n/content";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return pageMetadata(locale, "/menu", t.meta.menuTitle, t.meta.menuDescription);
}

// Collections + search pattern from vercel/commerce app/search (MIT): filters live in the
// URL (?category=&q=) and are applied on the server.
export default async function MenuPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const { category, q } = await searchParams;
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const L = (path: string) => withLocale(locale, path);
  const query = (q ?? "").trim().toLowerCase().slice(0, 60);
  const catalogue = publicCatalogue;
  const [allProducts, allCategories, defaultLead] = await Promise.all([catalogue.listProducts(), catalogue.listCategories(), readState((s) => s.settings.defaultLeadTimeDays)]);
  const products = allProducts.filter((p) => p.published).map((p) => localizeProduct(p, locale));
  const categories = allCategories.filter((c) => c.published).map((c) => localizeCategory(c, locale));
  const standard = categories.filter((c) => c.service === "standard");
  const activeCat = standard.find((c) => c.slug === category);
  const matches = (p: (typeof products)[number]) => !query || `${p.name} ${p.summary} ${p.flavourLabels.join(" ")} ${p.flavours.join(" ")}`.toLowerCase().includes(query);
  const fixed = products.filter((p) => p.pricing === "fixed" && (!activeCat || p.category === activeCat.slug) && matches(p));
  const quoted = products.filter((p) => p.pricing === "quote" && !activeCat && matches(p));
  const serviceOf = (slug: string) => categories.find((c) => c.slug === slug)?.service;
  const href = (cat?: string) => {
    const sp = new URLSearchParams();
    if (cat) sp.set("category", cat);
    if (query) sp.set("q", query);
    const s = sp.toString();
    return L(s ? `/menu?${s}` : "/menu");
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      {!activeCat && !query && fixed.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(menuItemListJsonLd(locale, fixed.map((p) => ({ name: p.name, slug: p.slug, image: p.images[0]?.src })))).replace(/</g, "\u003c") }} />}
      <p className="eyebrow">{t.menu.eyebrow}</p>
      <h1 className="mt-2 font-display text-5xl md:text-6xl">{activeCat?.name ?? t.menu.title}</h1>
      <p className="mt-4 max-w-xl text-muted-foreground">{activeCat?.description || t.menu.intro}</p>

      <div className="mt-8 flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-center md:justify-between">
        <nav aria-label={t.menu.categories} className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href={href()} aria-current={!activeCat ? "page" : undefined} className={cn("pb-1", !activeCat ? "border-b-2 border-rose font-semibold" : "text-muted-foreground hover:text-ink")}>{t.menu.all}</Link>
          {standard.map((c) => (
            <Link key={c.id} href={href(c.slug)} aria-current={activeCat?.id === c.id ? "page" : undefined} className={cn("pb-1", activeCat?.id === c.id ? "border-b-2 border-rose font-semibold" : "text-muted-foreground hover:text-ink")}>{c.name}</Link>
          ))}
        </nav>
        <form action={L("/menu")} role="search" className="md:w-72">
          {activeCat && <input type="hidden" name="category" value={activeCat.slug} />}
          <label htmlFor="q" className="sr-only">{t.menu.search}</label>
          <Input id="q" name="q" defaultValue={query} placeholder={t.menu.searchPlaceholder} className="bg-card" />
        </form>
      </div>

      {fixed.length === 0 && quoted.length === 0 && <p className="mt-10 text-muted-foreground">{fmt(t.menu.noMatch, { query })} <Link className="underline" href={L("/custom")}>{t.menu.noMatchLink}</Link>.</p>}

      <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:mt-10 sm:gap-x-8 sm:gap-y-12 lg:grid-cols-3">
        {fixed.map((p) => (
          <li key={p.id}>
            <Link href={L(`/menu/${p.slug}`)} className="group block">
              <ProductImage image={p.images[0]} tone={p.placeholderTone} label={p.name} tiers={p.category === "cupcakes" ? 1 : 3} sizes="(min-width: 1024px) 33vw, 50vw" className="aspect-[4/5] rounded-2xl sm:rounded-none" />
              <div className="mt-2 flex flex-col gap-0.5 sm:mt-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <h2 className="font-display text-lg leading-tight transition-colors group-hover:text-rose sm:text-2xl">{p.name}</h2>
                <span className="whitespace-nowrap text-sm font-semibold text-rose-deep sm:font-normal sm:text-ink">{fmt(t.common.from, { price: formatMoney(Math.min(...p.variants.map((v) => v.priceCents)), locale) })}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground sm:line-clamp-none sm:text-sm">{p.summary}</p>
              <p className="mt-1 hidden text-xs text-muted-foreground sm:block sm:mt-2">{(p.leadTimeDays ?? defaultLead) === 1 ? t.menu.noticeOne : fmt(t.menu.notice, { days: p.leadTimeDays ?? defaultLead })}</p>
            </Link>
          </li>
        ))}
      </ul>

      {quoted.length > 0 && (
        <>
          <h2 className="mt-20 font-display text-4xl">{t.menu.byQuote}</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {quoted.map((p) => (
              <li key={p.id} className="grid gap-4 py-6 sm:grid-cols-[7rem_1fr_auto] sm:items-center">
                <ProductImage image={p.images[0]} tone={p.placeholderTone} label={p.name} tiers={2} sizes="112px" className="aspect-square w-28" />
                <div>
                  <h3 className="font-display text-2xl">{p.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{p.summary}</p>
                </div>
                <Link href={L(`/custom${serviceOf(p.category) === "catering" ? "?type=catering" : ""}`)} className="text-sm font-semibold text-rose underline underline-offset-4">{t.menu.requestQuote}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
