"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { env, siteOpen } from "@/lib/config/env";
import { storeFor } from "@/lib/db/repos";
import { getPaymentProvider } from "@/lib/providers";
import { DomainError } from "@/lib/services/common";
import { startPurchase, theBook } from "@/lib/services/digital";
import { rateLimit } from "@/lib/rate-limit";
import { withLocale } from "@/lib/i18n/config";
import { requestLocale } from "@/lib/i18n/server";
import { translateError } from "@/lib/i18n/errors";

export type BookFormState = { error?: string; field?: string; values?: Record<string, string> } | null;

/** Recipe book: a pending purchase at the server's price, then the hosted checkout. */
export async function buyBook(_prev: BookFormState, form: FormData): Promise<BookFormState> {
  const locale = await requestLocale();
  const tr = (m: string) => translateError(m, locale);
  const values = { email: String(form.get("email") ?? ""), name: String(form.get("name") ?? ""), bookLang: String(form.get("bookLang") ?? "") };
  if (!siteOpen()) return { error: tr("Our online shop opens soon. Orders and requests are not open yet. Thank you for your patience!"), values };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`book:${ip}`, 5, 60_000)) return { error: tr("Too many attempts. Please wait a minute."), values };
  const bookLang = values.bookLang === "en" ? "en" : values.bookLang === "fr" ? "fr" : null;
  if (!bookLang) return { error: tr("Choose the book's language."), field: "bookLang", values };
  const store = await storeFor({ digital: true });
  let purchase;
  try {
    purchase = await store.tx((s) => startPurchase(s, { email: values.email, name: values.name, locale: bookLang }));
  } catch (e) {
    if (e instanceof DomainError) return { error: tr(e.message), field: e.field, values };
    throw e;
  }
  const title = store.read((s) => { const b = theBook(s)!; return (locale === "fr" && b.fr?.title) || b.title; });
  const base = env().APP_URL;
  const session = await (await getPaymentProvider()).createCheckoutSession({
    kind: "digital",
    orderId: purchase.id,
    orderNumber: purchase.id,
    amountCents: purchase.amountCents,
    description: title,
    successUrl: `${base}${withLocale(locale, `/book/thanks?p=${purchase.id}&s={CHECKOUT_SESSION_ID}`)}`,
    cancelUrl: `${base}${withLocale(locale, "/book")}`,
    customerEmail: purchase.email,
    locale,
  });
  await store.tx((s) => {
    const p = s.digitalPurchases!.find((x) => x.id === purchase.id);
    if (p) p.stripeSessionId = session.sessionId;
  });
  redirect(session.url);
}
