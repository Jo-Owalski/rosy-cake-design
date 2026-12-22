"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyOwnerDevices } from "@/lib/notify/push";
import { fulfilBookPayment } from "@/lib/services/digital-fulfil";
import { headers } from "next/headers";
import { z } from "zod";
import { newOrderScope, storeFor } from "@/lib/db/repos";
import { createStandardOrder, acceptQuote, findOrderByTokenHash } from "@/lib/services/orders";
import { applyWebhookPayment, orderBalance } from "@/lib/services/payments";
import { clearCart, getCart } from "@/lib/services/cart";
import { DomainError } from "@/lib/services/common";
import { hashToken } from "@/lib/domain/tokens";
import { env, siteOpen } from "@/lib/config/env";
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
  if (!siteOpen()) return { error: tr("Our online shop opens soon. Orders and requests are not open yet. Thank you for your patience!"), values: keep(form) };
  if (!rateLimit(`order:${await clientKey()}`, 10, 60_000)) return { error: tr("Too many attempts. Please wait a minute."), values: keep(form) };
  const parsed = checkoutSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), tr(i.message)])), values: keep(form) };
  const cartId = await cartIdFromCookie();
  const cartStore = await storeFor({ cartIds: cartId ? [cartId] : [] });
  const cart = cartStore.read((s) => getCart(s, cartId));
  if (!cart || cart.lines.length === 0) return { error: tr("Your cart is empty.") };
  const d = parsed.data;
  let token: string;
  try {
    const whatsapp = whatsappInput(d);
    const res = await createStandardOrder(await storeFor(await newOrderScope({ ...d, whatsapp })), {
      ...d,
      whatsapp,
      lines: cart.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, flavour: l.flavour ?? undefined, inscription: l.inscription ?? undefined })),
      marketingEmail: d.marketingEmail === "on",
      marketingWhatsapp: d.marketingWhatsapp === "on",
      locale,
    });
    token = res.token;
    // Owner's devices (admin app): after the response, never blocking or failing the order.
    after(() => notifyOwnerDevices({ title: "Nouvelle commande · New order", body: `${res.number} · ${d.name}`, url: `/fr/admin/orders/${res.orderId}`, tag: res.orderId }).catch(() => undefined));
  } catch (e) {
    if (e instanceof DomainError) return { error: tr(e.message), values: keep(form) };
    throw e;
  }
  await clearCart(cartStore, cart.id);
  await forgetCart();
  redirect(withLocale(locale, `/track/${token}?placed=1`));
}

async function orderForToken(token: string) {
  const hash = hashToken(token);
  return (await storeFor({ trackingHashes: [hash] })).read((s) => findOrderByTokenHash(s, hash));
}

export async function acceptQuoteAction(token: string, quoteId: string) {
  const locale = await requestLocale();
  const order = await orderForToken(token);
  if (!order) redirect(withLocale(locale, "/track?missing=1"));
  try {
    await acceptQuote(await storeFor({ orderIds: [order.id] }), { orderId: order.id, quoteId });
  } catch (e) {
    if (e instanceof DomainError) redirect(withLocale(locale, `/track/${token}?error=${encodeURIComponent(translateError(e.message, locale))}`));
    throw e;
  }
  redirect(withLocale(locale, `/track/${token}?accepted=1`));
}

/** Hosted checkout for exactly what is due now. Never trusts amounts from the client. */
export async function startCheckout(token: string) {
  const locale = await requestLocale();
  const order = await orderForToken(token);
  if (!order) redirect(withLocale(locale, "/track?missing=1"));
  const store = await storeFor({ orderIds: [order.id] });
  const { dueNowCents } = store.read((s) => orderBalance(s, order.id));
  if (dueNowCents <= 0) redirect(withLocale(locale, `/track/${token}`));
  const contact = store.read((s) => s.contacts.find((c) => c.id === order.contactId));
  const base = env().APP_URL;
  const session = await (await getPaymentProvider()).createCheckoutSession({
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
  if (data.orderId.startsWith("dpu_")) {
    await fulfilBookPayment({ eventId: sessionId, purchaseId: data.orderId, amountCents: data.amountCents, currency: "cad", sessionId });
    // Stripe fills {CHECKOUT_SESSION_ID} in the success URL; the mock does the same here.
    const back = returnUrl.replace(/\{CHECKOUT_SESSION_ID\}|%7BCHECKOUT_SESSION_ID%7D/g, encodeURIComponent(sessionId));
    redirect(back.startsWith(env().APP_URL) ? back : withLocale(locale, "/book"));
  }
  await applyWebhookPayment(await storeFor({ orderIds: [data.orderId], webhookKeys: [`mock:${sessionId}`] }), { provider: "mock", eventId: sessionId, orderId: data.orderId, amountCents: data.amountCents, currency: "cad", externalId: sessionId });
  const safeReturn = returnUrl.startsWith(env().APP_URL) ? returnUrl : withLocale(locale, "/track");
  redirect(safeReturn);
}

export async function openTracking(form: FormData) {
  const raw = String(form.get("link") ?? "").trim();
  const token = raw.split("/track/").pop()?.split("?")[0]?.replace(/[^A-Za-z0-9_-]/g, "") ?? "";
  redirect(withLocale(await requestLocale(), token ? `/track/${token}` : "/track?missing=1"));
}
