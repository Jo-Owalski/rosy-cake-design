import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { storeFor } from "@/lib/db/repos";
import { verifyPayToken } from "@/lib/domain/pay-link";
import { hasLocale, withLocale, type Locale } from "@/lib/i18n/config";
import { getPaymentProvider } from "@/lib/providers";
import { rateLimit } from "@/lib/rate-limit";
import { orderBalance } from "@/lib/services/payments";

/**
 * "Pay now" link from a payment reminder: checks the signed link, then opens a fresh hosted
 * checkout for exactly what is due now (server-computed), or explains that nothing is due.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ lang: string; token: string }> }) {
  const { lang, token } = await params;
  const locale: Locale = hasLocale(lang) ? lang : "en";
  const base = env().APP_URL.replace(/\/$/, "");
  const done = (state: string) => NextResponse.redirect(`${base}${withLocale(locale, `/pay/done?state=${state}`)}`, 303);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`pay:${ip}`, 20, 60_000)) return new Response("Too many requests", { status: 429 });

  const checked = verifyPayToken(env().SESSION_SECRET, token);
  if ("error" in checked) return done(checked.error);
  const store = await storeFor({ orderIds: [checked.orderId] });
  const info = store.read((s) => {
    const order = s.orders.find((o) => o.id === checked.orderId);
    if (!order) return null;
    const { dueNowCents } = orderBalance(s, order.id);
    return { order, dueNowCents, email: s.contacts.find((c) => c.id === order.contactId)?.email ?? undefined };
  });
  if (!info || info.order.status === "cancelled") return done("unavailable");
  if (info.dueNowCents <= 0) return done("paid");
  const session = await (await getPaymentProvider()).createCheckoutSession({
    orderId: info.order.id,
    orderNumber: info.order.number,
    amountCents: info.dueNowCents,
    description: `${info.order.number} — ${info.order.status === "awaiting_deposit" ? "deposit" : "payment"}`,
    successUrl: `${base}${withLocale(locale, "/pay/done?state=thanks")}`,
    cancelUrl: `${base}${withLocale(locale, "/pay/done?state=cancelled")}`,
    customerEmail: info.email,
    locale,
  });
  return NextResponse.redirect(session.url, 303);
}
