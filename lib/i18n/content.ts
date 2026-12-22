import type { BusinessSettings, Category, Product, Variant } from "@/lib/db/types";
import type { Locale } from "./config";

/**
 * Owner-edited content in the requested language. English is the base; French overrides
 * individual fields when the owner has filled them in, otherwise English is shown.
 */
const pick = (fr: string | undefined, en: string) => (fr && fr.trim() ? fr : en);

export function localizeVariant(v: Variant, locale: Locale): Variant {
  if (locale === "en" || !v.fr) return v;
  return { ...v, label: pick(v.fr.label, v.label), servings: pick(v.fr.servings, v.servings) };
}

/** Flavours keep their English value (stored on orders); `flavourLabels` gives what to display. */
export function localizeProduct(p: Product, locale: Locale): Product & { flavourLabels: string[] } {
  const flavourLabels = p.flavours.map((f, i) => (locale === "fr" ? pick(p.fr?.flavours?.[i], f) : f));
  if (locale === "en" || !p.fr) return { ...p, flavourLabels };
  return {
    ...p,
    name: pick(p.fr.name, p.name),
    summary: pick(p.fr.summary, p.summary),
    description: pick(p.fr.description, p.description),
    allergenNote: pick(p.fr.allergenNote, p.allergenNote),
    variants: p.variants.map((v) => localizeVariant(v, locale)),
    images: p.images.map((i) => ({ ...i, alt: pick(p.fr?.imageAlts?.[i.id], i.alt) })),
    flavourLabels,
  };
}

export function localizeCategory(c: Category, locale: Locale): Category {
  if (locale === "en" || !c.fr) return c;
  return { ...c, name: pick(c.fr.name, c.name), description: pick(c.fr.description, c.description) };
}

export function localizeSettings(s: BusinessSettings, locale: Locale): BusinessSettings {
  if (locale === "en" || !s.fr) return s;
  const fr = s.fr;
  return {
    ...s,
    brand: { ...s.brand, tagline: pick(fr.tagline, s.brand.tagline) },
    serviceArea: pick(fr.serviceArea, s.serviceArea),
    taxLabel: pick(fr.taxLabel, s.taxLabel),
    openingHours: fr.openingHours?.length ? fr.openingHours : s.openingHours,
    policies: fr.policies?.length ? fr.policies : s.policies,
    hero: fr.hero?.title ? fr.hero : s.hero,
  };
}

/** Display label for an English flavour value stored on a cart line or order item. */
export function flavourLabel(product: Product | undefined, value: string | null, locale: Locale): string | null {
  if (!value || !product || locale === "en") return value;
  const i = product.flavours.indexOf(value);
  return i >= 0 ? pick(product.fr?.flavours?.[i], value) : value;
}
