import type { MetadataRoute } from "next";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { locales, withLocale } from "@/lib/i18n/config";

/** Every public page in English and French, each listing its other-language alternate. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const products = (await publicCatalogue.listProducts()).filter((p) => p.published && p.pricing === "fixed").map((p) => p.slug);
  const paths = ["/", "/menu", "/custom", "/custom?type=catering", "/policies", "/links", ...products.map((slug) => `/menu/${slug}`)];
  return paths.flatMap((path) =>
    locales.map((locale) => ({
      url: `${base}${withLocale(locale, path)}`,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${base}${withLocale(l, path)}`])) },
    })),
  );
}
