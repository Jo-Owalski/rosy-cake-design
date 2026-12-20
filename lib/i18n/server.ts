import { lang } from "next/root-params";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { LOCALE_COOKIE, hasLocale, negotiateLocale, withLocale, type Locale } from "./config";
import type { AdminDictionary, Dictionary } from "./dictionaries/types";
import { translateError } from "./errors";

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import("./dictionaries/en").then((m) => m.default),
  fr: () => import("./dictionaries/fr").then((m) => m.default),
};

/** Locale of the current page, from the [lang] root segment (Server Components only). */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  if (!hasLocale(value)) notFound();
  return value;
}

export async function getDictionary(locale?: Locale): Promise<Dictionary> {
  return dictionaries[locale ?? (await getLocale())]();
}

/**
 * Locale for Server Actions and Route Handlers, where root params are not available.
 * The proxy keeps the NEXT_LOCALE cookie in step with the URL; Accept-Language is the fallback.
 */
export async function requestLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (hasLocale(c)) return c;
  return negotiateLocale((await headers()).get("accept-language"));
}

export { translateError };

/** Locale-prefixing helper for Server Components: const L = await localeHref(); L("/admin/orders"). */
export async function localeHref(): Promise<(path: string) => string> {
  const locale = await getLocale();
  return (path: string) => withLocale(locale, path);
}

const adminDictionaries: Record<Locale, () => Promise<AdminDictionary>> = {
  en: () => import("./dictionaries/admin-en").then((m) => m.default),
  fr: () => import("./dictionaries/admin-fr").then((m) => m.default),
};

/** Owner dashboard strings in the URL's language. */
export async function getAdminDictionary(locale?: Locale): Promise<AdminDictionary> {
  return adminDictionaries[locale ?? (await getLocale())]();
}
