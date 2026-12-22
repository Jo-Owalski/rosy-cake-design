import { connection } from "next/server";
import { storeFor } from "@/lib/db/repos";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { locales, withLocale, type Locale } from "@/lib/i18n/config";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";
import { localizeCategory, localizeProduct, localizeSettings } from "@/lib/i18n/content";
import { formatMoney } from "@/lib/i18n/format";
import { absolute } from "@/lib/seo";

/**
 * /llms.txt (llmstxt.org): a plain summary for AI assistants, in English then French, built from
 * the catalogue and the owner's Settings only. Prices are "from" prices; checkout is authoritative.
 */
export async function GET() {
  await connection();
  const [{ settings, recipes }, products, categories] = await Promise.all([
    (await storeFor({ recipes: true })).read((s) => ({ settings: s.settings, recipes: s.recipes ?? [] })),
    publicCatalogue.listProducts(),
    publicCatalogue.listCategories(),
  ]);
  const section = (locale: Locale) => {
    const t = locale === "fr" ? fr : en;
    const s = localizeSettings(settings, locale);
    const L = (p: string) => absolute(withLocale(locale, p));
    const cats = categories.filter((c) => c.published).map((c) => localizeCategory(c, locale));
    const items = products.filter((p) => p.published).map((p) => localizeProduct(p, locale));
    const lines = [
      `## ${locale === "fr" ? "Français" : "English"}`,
      "",
      `> ${t.meta.description}`,
      "",
      ...(settings.isDemoData ? [`${t.common.demo}: ${t.common.demoBanner}`, ""] : []),
      `- ${t.nav.menu}: ${L("/menu")}`,
      `- ${t.nav.custom}: ${L("/custom")}`,
      `- ${t.nav.catering}: ${L("/custom?type=catering")}`,
      `- ${t.meta.policies}: ${L("/policies")}`,
      ...(s.serviceArea ? [`- ${s.serviceArea}`] : []),
      ...(s.contactEmail ? [`- ${s.contactEmail}`] : []),
      ...(s.contactPhone ? [`- ${s.contactPhone}`] : []),
      "",
      ...cats.flatMap((c) => {
        const inCat = items.filter((p) => p.category === c.slug);
        if (!inCat.length) return [];
        return [`### ${c.name}`, "", ...inCat.map((p) => {
          const from = p.pricing === "fixed" && p.variants.length ? ` (${t.common.from.replace("{price}", formatMoney(Math.min(...p.variants.map((v) => v.priceCents)), locale))})` : "";
          return `- [${p.name}](${p.pricing === "fixed" ? L(`/menu/${p.slug}`) : L("/custom")})${from}: ${p.summary}`;
        }), ""];
      }),
      ...(() => {
        const own = recipes.filter((r) => r.locale === locale && r.status === "published");
        return own.length ? [`### ${t.recipes.title}`, "", ...own.map((r) => `- [${r.title}](${L(`/recipes/${r.slug}`)})${r.summary ? `: ${r.summary}` : ""}`), ""] : [];
      })(),
    ];
    return lines.join("\n");
  };
  const body = [`# ${settings.brand.name}`, "", ...locales.map(section)].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
