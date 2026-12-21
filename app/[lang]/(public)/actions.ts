"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { getStore } from "@/lib/db";
import { createStandardOrder, acceptQuote, findOrderByTokenHash } from "@/lib/services/orders";
import { applyWebhookPayment, orderBalance } from "@/lib/services/payments";
import { clearCart, getCart } from "@/lib/services/cart";
import { DomainError } from "@/lib/services/common";
import { hashToken } from "@/lib/domain/tokens";
import { env } from "@/lib/config/env";
import { getPaymentProvider } from "@/lib/providers";
import { verifyMockSession } from "@/lib/providers/payments/mock";
import { rateLimit } from "@/lib/rate-limit";
import { phoneFormFields, refineWhatsapp, whatsappInput } from "@/lib/domain/phone";
import { cartIdFromCookie, forgetCart } from "@/components/cart/actions";
import { withLocale } from "@/lib/i18n/config";
import { requestLocale, translateError } from "@/lib/i18n/server";

/** `values` brings the customer's answers back after an error (React resets the form after an action). */
export type FormState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | undefined;

const KEEP = ["requestedDate", "fulfillment", "deliveryAddress", "name", "email", "phone", "whatsappSame", "whatsapp", "notes", "promoCode", "marketingEmail", "marketingWhatsapp"] as const;
const keep = (form: FormData) => Object.fromEntries(KEEP.flatMap((k) => (typeof form.get(k) === "string" ? [[k, String(form.get(k)).slice(0, 1000)]] : [])));

const opt = (s: z.ZodString) => s.optional().transform((v) => (v?.trim() ? v.trim() : undefined));

const checkoutSchema = z.object({
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  fulfillment: z.enum(["pickup", "delivery"]),
  deliveryAddress: opt(z.string().max(200)),
  name: z.string().trim().min(2, "Enter your name").max(80),
  ...phoneFormFields,
  email: opt(z.string().email("Enter a valid email").max(120)),
  notes: opt(z.string().max(1000)),
  promoCode: opt(z.string().max(40)),
  marketingEmail: z.literal("on").optional(),
  marketingWhatsapp: z.literal("on").optional(),
}).superRefine(refineWhatsapp);

async function clientKey() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/**
 * Checkout (Commerce pattern: the cart lives on the server). Lines are read from the
 * server-side cart and re-priced from the catalogue inside createStandardOrder; nothing
 * about price, tax or deposit is accepted from the browser.
 */
export async function placeCartOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const locale = await requestLocale();
  const tr = (m: string) => translateError(m, locale);
  if (!rateLimit(`order:${await clientKey()}`, 10, 60_000)) return { error: tr("Too many attempts. Please wait a minute."), values: keep(form) };
  const parsed = checkoutSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), tr(i.message)])), values: keep(form) };
  const store = getStore();
  const cartId = await cartIdFromCookie();
  const cart = store.read((s) => getCart(s, cartId));
  if (!cart || cart.lines.length === 0) return { error: tr("Your cart is empty.") };
  const d = parsed.data;
  let token: string;
  try {
    const res = await createStandardOrder(store, {
      ...d,
      whatsapp: whatsappInput(d),
      lines: cart.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, flavour: l.flavour ?? undefined, inscription: l.inscription ?? undefined })),
      marketingEmail: d.marketingEmail === "on",
      marketingWhatsapp: d.marketingWhatsapp === "on",
      locale,
    });
    token = res.token;
  } catch (e) {
    if (e instanceof DomainError) return { error: tr(e.message), values: keep(form) };
    throw e;
  }
  await clearCart(store, cart.id);
  await forgetCart();
  redirect(withLocale(locale, `/track/${token}?placed=1`));
}

function orderForToken(token: string) {
  return getStore().read((s) => findOrderByTokenHash(s, hashToken(token)));
}

export async function acceptQuoteAction(token: string, quoteId: string) {
  const locale = await requestLocale();
  const order = orderForToken(token);
  if (!order) redirect(withLocale(locale, "/track?missing=1"));
  try {
    await acceptQuote(getStore(), { orderId: order.id, quoteId });
  } catch (e) {
    if (e instanceof DomainError) redirect(withLocale(locale, `/track/${token}?error=${encodeURIComponent(translateError(e.message, locale))}`));
    throw e;
  }
  redirect(withLocale(locale, `/track/${token}?accepted=1`));
}

/** Hosted checkout for exactly what is due now. Never trusts amounts from the client. */
export async function startCheckout(token: string) {
  const store = getStore();
  const locale = await requestLocale();
  const order = orderForToken(token);
  if (!order) redirect(withLocale(locale, "/track?missing=1"));
  const { dueNowCents } = store.read((s) => orderBalance(s, order.id));
  if (dueNowCents <= 0) redirect(withLocale(locale, `/track/${token}`));
  const contact = store.read((s) => s.contacts.find((c) => c.id === order.contactId));
  const base = env().APP_URL;
  const session = await getPaymentProvider().createCheckoutSession({
    orderId: order.id,
    orderNumber: order.number,
    amountCents: dueNowCents,
    description: `${order.number} — ${order.status === "awaiting_deposit" ? "deposit" : "payment"}`,
    successUrl: `${base}${withLocale(locale, `/track/${token}?paid=1`)}`,
    cancelUrl: `${base}${withLocale(locale, `/track/${token}`)}`,
    customerEmail: contact?.email ?? undefined,
    locale,
  });
  redirect(session.url);
}

/** Mock checkout only: simulates the provider webhook. The signed session prevents tampering. */
export async function completeMockCheckout(sessionId: string, returnUrl: string) {
  if (env().APP_MODE !== "mock") throw new Error("Mock checkout is disabled in live mode");
  const locale = await requestLocale();
  const data = verifyMockSession(env().MOCK_WEBHOOK_SECRET, sessionId);
  if (!data) redirect(withLocale(locale, "/track?expired=1"));
  await applyWebhookPayment(getStore(), { provider: "mock", eventId: sessionId, orderId: data.orderId, amountCents: data.amountCents, currency: "cad", externalId: sessionId });
  const safeReturn = returnUrl.startsWith(env().APP_URL) ? returnUrl : withLocale(locale, "/track");
  redirect(safeReturn);
}

export async function openTracking(form: FormData) {
  const raw = String(form.get("link") ?? "").trim();
  const token = raw.split("/track/").pop()?.split("?")[0]?.replace(/[^A-Za-z0-9_-]/g, "") ?? "";
  redirect(withLocale(await requestLocale(), token ? `/track/${token}` : "/track?missing=1"));
}
