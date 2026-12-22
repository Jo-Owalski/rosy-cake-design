import { NextResponse } from "next/server";
import { fulfilBookPayment } from "@/lib/services/digital-fulfil";
import { storeFor } from "@/lib/db/repos";
import { credential } from "@/lib/providers";
import { getEmailProvider } from "@/lib/providers";
import { disputeAlertEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";
import { orderIdForPaymentIntent, succeededRefunds, verifyStripeEvent } from "@/lib/providers/payments/stripe";
import { applyStripeDispute, applyStripeRefunds, applyWebhookPayment } from "@/lib/services/payments";

const piId = (v: unknown) => (typeof v === "string" ? v : (v as { id?: string } | null)?.id ?? null);

/**
 * Stripe webhook: verify the signature on the raw body, then apply idempotently
 * (event id dedupe inside applyWebhookPayment). The only path that marks a card payment paid.
 * Not tested against a real Stripe account yet (no credentials connected).
 */
export async function POST(req: Request) {
  const key = await credential("STRIPE_SECRET_KEY");
  const secret = await credential("STRIPE_WEBHOOK_SECRET");
  if (!key || !secret) return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
  const raw = await req.text();
  let event;
  try {
    event = verifyStripeEvent(key, raw, req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    // Recipe-book purchase (no order): paid → download link by email.
    if (session.payment_status === "paid" && session.metadata?.kind === "digital" && session.metadata.purchaseId && session.amount_total) {
      await fulfilBookPayment({ eventId: event.id, purchaseId: session.metadata.purchaseId, amountCents: session.amount_total, currency: session.currency ?? "", sessionId: session.id, paymentIntentId: piId(session.payment_intent) });
    } else if (session.payment_status === "paid" && session.metadata?.orderId && session.amount_total) {
      await applyWebhookPayment(await storeFor({ orderIds: [session.metadata.orderId], webhookKeys: [`stripe:${event.id}`] }), {
        provider: "stripe",
        eventId: event.id,
        orderId: session.metadata.orderId,
        amountCents: session.amount_total,
        currency: session.currency ?? "",
        externalId: session.id,
        paymentIntentId: piId(session.payment_intent),
      });
    }
  }

  // Refunds made in the Stripe dashboard: recorded once per Stripe refund id.
  if (event.type === "charge.refunded") {
    const charge = event.data.object;
    const pi = piId(charge.payment_intent);
    const orderId = pi ? await orderIdForPaymentIntent(key, pi) : null;
    if (pi && orderId) {
      await applyStripeRefunds(await storeFor({ orderIds: [orderId], webhookKeys: [`stripe:${event.id}`] }), { eventId: event.id, paymentIntentId: pi, refunds: await succeededRefunds(key, charge.id) });
    }
  }

  // Card disputes: flag the order and tell the owner (they must answer in Stripe before the deadline).
  if (event.type === "charge.dispute.created" || event.type === "charge.dispute.closed") {
    const dispute = event.data.object;
    const pi = piId(dispute.payment_intent);
    const orderId = pi ? await orderIdForPaymentIntent(key, pi) : null;
    if (pi && orderId) {
      const store = await storeFor({ orderIds: [orderId], webhookKeys: [`stripe:${event.id}`] });
      const res = await applyStripeDispute(store, { eventId: event.id, paymentIntentId: pi, disputeId: dispute.id, status: dispute.status, amountCents: dispute.amount, closed: event.type === "charge.dispute.closed" });
      const info = store.read((s) => ({ to: s.settings.ownerNotifyEmail, number: s.orders.find((o) => o.id === orderId)?.number ?? "", footer: footerFrom(s.settings) }));
      if (!res.duplicate && res.orderId && info.to && event.type === "charge.dispute.created") {
        await (await getEmailProvider()).send({ to: info.to, ...disputeAlertEmail("fr", { orderNumber: info.number, amountCents: dispute.amount }, info.footer) });
      }
    }
  }
  return NextResponse.json({ received: true });
}
