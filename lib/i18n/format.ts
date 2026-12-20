import { localeTag, type Locale } from "./config";

/** Fill {placeholders}. Unknown keys are left as-is so a missing value is visible, not silent. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

const money = { en: new Intl.NumberFormat(localeTag.en, { style: "currency", currency: "CAD" }), fr: new Intl.NumberFormat(localeTag.fr, { style: "currency", currency: "CAD" }) };
export function formatMoney(cents: number, locale: Locale): string {
  return money[locale].format(cents / 100);
}

/** A calendar date (YYYY-MM-DD) shown without timezone shifts. */
export function formatDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(localeTag[locale], { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/** An instant shown as a date in the business timezone. */
export function formatInstantDate(iso: string, locale: Locale, timeZone = "America/Edmonton"): string {
  return new Date(iso).toLocaleDateString(localeTag[locale], { timeZone, year: "numeric", month: "short", day: "numeric" });
}

export function formatPercentBps(bps: number, locale: Locale): string {
  return new Intl.NumberFormat(localeTag[locale], { maximumFractionDigits: 2 }).format(bps / 100);
}
