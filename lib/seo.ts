import type { Metadata } from "next";
import { socialLinkList } from "@/lib/domain/social";
import type { BusinessSettings, Product } from "@/lib/db/types";
import { locales, localeTag, ogLocale, withLocale, type Locale } from "@/lib/i18n/config";

/**
 * Search and AI-assistant metadata. Every fact comes from the owner's Settings or the catalogue;
 * nothing is invented (no ratings, no price range, no hours that are not in Settings).
 */
export const siteUrl = () => (process.env.APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, "");
export const absolute = (path: string) => (/^https?:\/\//.test(path) ? path : `${siteUrl()}${path.startsWith("/") ? "" : "/"}${path}`);

/** Canonical URL of this page and its other-language version (hreflang), plus x-default (English). */
export function pageAlternates(locale: Locale, path: string): Metadata["alternates"] {
  return {
    canonical: withLocale(locale, path),
    languages: { ...Object.fromEntries(locales.map((l) => [localeTag[l], withLocale(l, path)])), "x-default": withLocale("en", path) },
  };
}

/** Open Graph for a page: the layout's site-wide fields are repeated because Next replaces, not merges, this object. */
export function pageOpenGraph(locale: Locale, path: string, title: string, description?: string, images?: { url: string; alt: string }[]): Metadata["openGraph"] {
  return {
    type: "website",
    siteName: "Rosy Cake Design",
    locale: ogLocale[locale],
    alternateLocale: locales.filter((l) => l !== locale).map((l) => ogLocale[l]),
    url: withLocale(locale, path),
    title,
    ...(description ? { description } : {}),
    // Product photos when there are some; otherwise the generated brand image (app/[lang]/opengraph-image.tsx).
    images: images?.length ? images : [{ url: withLocale(locale, "/opengraph-image"), width: 1200, height: 630, alt: "Rosy Cake Design" }],
  };
}

/** Everything a page needs for search engines and link previews. */
export function pageMetadata(locale: Locale, path: string, title: string, description?: string, images?: { url: string; alt: string }[]): Metadata {
  return {
    title,
    ...(description ? { description } : {}),
    alternates: pageAlternates(locale, path),
    openGraph: pageOpenGraph(locale, path, title, description, images),
  };
}

type Crumb = { name: string; path: string };
export function breadcrumbJsonLd(locale: Locale, crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absolute(withLocale(locale, c.path)) })),
  };
}

/** The bakery, from Settings only. Empty settings fields are simply left out. */
export function bakeryJsonLd(locale: Locale, s: BusinessSettings, description: string) {
  const sameAs = [...socialLinkList(s.social).map((l) => l.url), s.googleReviewUrl].filter((u) => /^https?:\/\//.test(u ?? ""));
  return {
    "@context": "https://schema.org",
    "@type": "Bakery",
    "@id": `${siteUrl()}/#bakery`,
    name: s.brand.name,
    description,
    url: absolute(withLocale(locale, "/")),
    logo: absolute("/brand/logo.svg"),
    image: absolute(withLocale(locale, "/opengraph-image")),
    ...(s.contactPhone ? { telephone: s.contactPhone } : {}),
    ...(s.contactEmail ? { email: s.contactEmail } : {}),
    address: { "@type": "PostalAddress", ...(s.address ? { streetAddress: s.address } : {}), addressLocality: "Calgary", addressRegion: "AB", addressCountry: "CA" },
    ...(s.serviceArea ? { areaServed: s.serviceArea } : { areaServed: "Calgary" }),
    ...(s.openingHours?.length ? { openingHours: s.openingHours.map((h) => `${h.day} ${h.hours}`) } : {}),
    hasMenu: absolute(withLocale(locale, "/menu")),
    ...(sameAs.length ? { sameAs } : {}),
    inLanguage: locales.map((l) => localeTag[l]),
  };
}

/** A product: made to order, priced in CAD from its sizes. */
export function productJsonLd(locale: Locale, p: Product, brandName: string) {
  const url = absolute(withLocale(locale, `/menu/${p.slug}`));
  const prices = p.variants.map((v) => v.priceCents);
  const images = p.images.map((i) => absolute(i.src));
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    inLanguage: localeTag[locale],
    name: p.name,
    description: p.description || p.summary,
    url,
    image: images.length ? images : [absolute(withLocale(locale, "/opengraph-image"))],
    brand: { "@type": "Brand", name: brandName },
    ...(prices.length && p.pricing === "fixed"
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "CAD",
            lowPrice: (Math.min(...prices) / 100).toFixed(2),
            highPrice: (Math.max(...prices) / 100).toFixed(2),
            offerCount: prices.length,
            availability: "https://schema.org/MadeToOrder",
            url,
          },
        }
      : {}),
  };
}

/** Recipe structured data (schema.org/Recipe) from the owner's own recipe, nothing invented. */
export function recipeJsonLd(r: import("@/lib/db/types").Recipe, brand: string, url: string) {
  const iso = (m: number | null) => (m == null ? undefined : `PT${m}M`);
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: r.title,
    ...(r.summary ? { description: r.summary } : {}),
    ...(r.coverPath ? { image: [absolute(r.coverPath)] } : {}),
    author: { "@type": "Organization", name: brand },
    ...(r.publishedAt ? { datePublished: r.publishedAt.slice(0, 10) } : {}),
    inLanguage: r.locale === "fr" ? "fr-CA" : "en-CA",
    ...(r.prepMinutes != null ? { prepTime: iso(r.prepMinutes) } : {}),
    ...(r.cookMinutes != null ? { cookTime: iso(r.cookMinutes) } : {}),
    ...(r.prepMinutes != null || r.cookMinutes != null ? { totalTime: iso((r.prepMinutes ?? 0) + (r.cookMinutes ?? 0)) } : {}),
    ...(r.servings ? { recipeYield: r.servings } : {}),
    ...(r.tags.length ? { keywords: r.tags.join(", ") } : {}),
    recipeIngredient: r.ingredients,
    recipeInstructions: r.steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
    url,
  };
}

/**
 * Search snippet for a product, from its own data only: summary, "from" price, notice and city.
 * Kept within 155 characters; nothing is added that the product or Settings do not say.
 */
export function productDescription(p: { summary: string; pricing: "fixed" | "quote"; variants: { priceCents: number }[]; leadTimeDays: number | null }, parts: { from: (price: string) => string; notice: (days: number) => string; formatPrice: (c: number) => string; place: string }) {
  const bits = [p.summary.trim().replace(/\.$/, "")];
  if (p.pricing === "fixed" && p.variants.length) bits.push(parts.from(parts.formatPrice(Math.min(...p.variants.map((v) => v.priceCents)))));
  if (p.leadTimeDays) bits.push(parts.notice(p.leadTimeDays));
  if (parts.place) bits.push(parts.place);
  let out = "";
  for (const b of bits.filter(Boolean)) {
    const next = out ? `${out} · ${b}` : b;
    if (next.length > 155) break;
    out = next;
  }
  return out || p.summary.slice(0, 155);
}

/** Menu page: the published products as an ItemList (names, links, images), no invented data. */
export function menuItemListJsonLd(locale: Locale, items: { name: string; slug: string; image?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absolute(withLocale(locale, `/menu/${p.slug}`)), name: p.name, ...(p.image ? { image: absolute(p.image) } : {}) })),
  };
}

/** FAQPage from the owner's own policies (title = question, body = answer). Never built from demo data. */
export function policiesFaqJsonLd(policies: { title: string; body: string }[]) {
  const qa = policies.filter((p) => p.title.trim() && p.body.trim());
  if (!qa.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: qa.map((p) => ({ "@type": "Question", name: p.title, acceptedAnswer: { "@type": "Answer", text: p.body } })),
  };
}
