import type { MetadataRoute } from "next";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { locales, withLocale } from "@/lib/i18n/config";
import { storeFor } from "@/lib/db/repos";

/** Every public page in English and French, each listing its other-language alternate. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const products = (await publicCatalogue.listProducts()).filter((p) => p.published && p.pricing === "fixed").map((p) => p.slug);
  const paths = ["/", "/menu", "/custom", "/custom?type=catering", "/policies", "/links", "/recipes", "/book", ...products.map((slug) => `/menu/${slug}`)];
  // Recipes are written per language: each lists only the other version it is linked to.
  const recipes = (await storeFor({ recipes: true })).read((st) => (st.recipes ?? []).filter((r) => r.status === "published"));
  const recipeEntries = recipes.map((r) => {
    const other = recipes.find((x) => x.locale !== r.locale && (x.id === r.translationOf || x.translationOf === r.id));
    const own = `${base}${withLocale(r.locale, `/recipes/${r.slug}`)}`;
    return { url: own, ...(other ? { alternates: { languages: { [r.locale]: own, [other.locale]: `${base}${withLocale(other.locale, `/recipes/${other.slug}`)}` } } } : {}) };
  });
  return [...paths.flatMap((path) =>
    locales.map((locale) => ({
      url: `${base}${withLocale(locale, path)}`,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${base}${withLocale(l, path)}`])) },
    })),
  ), ...recipeEntries];
}
