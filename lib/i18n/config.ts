/**
 * Locale config shared by server and client code. English and French, sub-path routing
 * (/en/..., /fr/...) as in the Next.js internationalization guide. No i18n library (owner decision).
 */
export const locales = ["en", "fr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const hasLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (locales as readonly string[]).includes(value);

export const toLocale = (value: unknown): Locale => (hasLocale(value) ? value : defaultLocale);

/** BCP 47 tag used for Intl formatting and <html lang>. */
export const localeTag: Record<Locale, string> = { en: "en-CA", fr: "fr-CA" };
export const ogLocale: Record<Locale, string> = { en: "en_CA", fr: "fr_CA" };
export const localeName: Record<Locale, string> = { en: "English", fr: "Français" };

/** Prefix an app path with the locale: withLocale("fr", "/menu?x=1") -> "/fr/menu?x=1". */
export function withLocale(locale: Locale, path: string): string {
  if (!path.startsWith("/")) path = `/${path}`;
  const stripped = stripLocale(path);
  return stripped === "/" ? `/${locale}` : `/${locale}${stripped}`;
}

/** Remove a leading locale segment: "/fr/menu" -> "/menu", "/fr" -> "/". */
export function stripLocale(path: string): string {
  const m = /^\/(en|fr)(?=\/|\?|#|$)/.exec(path);
  if (!m) return path;
  const rest = path.slice(m[0].length);
  return rest === "" || rest.startsWith("?") || rest.startsWith("#") ? `/${rest}` : rest;
}

export function localeFromPath(path: string): Locale | null {
  const m = /^\/(en|fr)(?=\/|$)/.exec(path);
  return m ? (m[1] as Locale) : null;
}

/** Minimal Accept-Language negotiation (q-values honoured; language subtag only). */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return defaultLocale;
  const ranked = acceptLanguage
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { lang: tag.toLowerCase().split("-")[0], weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  for (const r of ranked) if (hasLocale(r.lang)) return r.lang;
  return defaultLocale;
}
