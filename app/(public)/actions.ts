"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getStore } from "@/lib/db";
import { createStandardOrder, acceptQuote, findOrderByTokenHash } from "@/lib/services/orders";
import { applyWebhookPayment, orderBalance } from "@/lib/services/payments";
import { DomainError } from "@/lib/services/common";
import { hashToken } from "@/lib/domain/tokens";
import { env } from "@/lib/config/env";
import { getPaymentProvider } from "@/lib/providers";
import { verifyMockSession } from "@/lib/providers/payments/mock";
import { rateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

export type FormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

const opt = (s: z.ZodString) => s.optional().transform((v) => (v?.trim() ? v.trim() : undefined));

const orderSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1, "Choose a size"),
  quantity: z.coerce.number().int().min(1).max(20),
  flavour: opt(z.string().max(60)),
  inscription: opt(z.string().max(60)),
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  fulfillment: z.enum(["pickup", "delivery"]),
  deliveryAddress: opt(z.string().max(200)),
  name: z.string().trim().min(2, "Enter your name").max(80),
  phone: opt(z.string().max(30)),
  email: opt(z.string().email("Enter a valid email").max(120)),
  notes: opt(z.string().max(1000)),
  promoCode: opt(z.string().max(40)),
  marketingEmail: z.literal("on").optional(),
  marketingWhatsapp: z.literal("on").optional(),
});

async function clientKey() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function placeOrder(_prev: FormState, form: FormData): Promise<FormState> {
  if (!rateLimit(`order:${await clientKey()}`, 10, 60_000)) return { error: "Too many attempts. Please wait a minute." };
  const parsed = orderSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const d = parsed.data;
  let token: string;
  try {
    const res = await createStandardOrder(getStore(), {
      ...d,
      marketingEmail: d.marketingEmail === "on",
      marketingWhatsapp: d.marketingWhatsapp === "on",
    });
    token = res.token;
  } catch (e) {
    if (e instanceof DomainError) return { error: e.message };
    throw e;
  }
  redirect(`/track/${token}?placed=1`);
}

export async function acceptQuoteAction(token: string, quoteId: string) {
  const store = getStore();
  const order = store.read((s) => findOrderByTokenHash(s, hashToken(token)));
  if (!order) redirect("/track?missing=1");
  try {
    await acceptQuote(store, { orderId: order.id, quoteId });
  } catch (e) {
    if (e instanceof DomainError) redirect(`/track/${token}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/track/${token}?accepted=1`);
}

/** Creates a hosted checkout for exactly what is due now. Never trusts amounts from the client. */
export async function startCheckout(token: string) {
  const store = getStore();
  const order = store.read((s) => findOrderByTokenHash(s, hashToken(token)));
  if (!order) redirect("/track?missing=1");
  const { dueNowCents } = store.read((s) => orderBalance(s, order.id));
  if (dueNowCents <= 0) redirect(`/track/${token}`);
  const contact = store.read((s) => s.contacts.find((c) => c.id === order.contactId));
  const base = env().APP_URL;
  const session = await getPaymentProvider().createCheckoutSession({
    orderId: order.id,
    orderNumber: order.number,
    amountCents: dueNowCents,
    description: `${order.number} — ${order.status === "awaiting_deposit" ? "deposit" : "balance"}`,
    successUrl: `${base}/track/${token}?paid=1`,
    cancelUrl: `${base}/track/${token}`,
    customerEmail: contact?.email,
  });
  redirect(session.url);
}

/** Mock checkout only: simulates the provider webhook. The signed session prevents tampering. */
export async function completeMockCheckout(sessionId: string, returnUrl: string) {
  if (env().APP_MODE !== "mock") throw new Error("Mock checkout is disabled in live mode");
  const data = verifyMockSession(env().MOCK_WEBHOOK_SECRET, sessionId);
  if (!data) redirect("/track?expired=1");
  await applyWebhookPayment(getStore(), { provider: "mock", eventId: sessionId, orderId: data.orderId, amountCents: data.amountCents, currency: "cad", externalId: sessionId });
  const safeReturn = returnUrl.startsWith(env().APP_URL) ? returnUrl : "/track";
  redirect(safeReturn);
}
