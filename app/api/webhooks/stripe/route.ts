import { NextResponse } from "next/server";
import { storeFor } from "@/lib/db/repos";
import { credential } from "@/lib/providers";
import { verifyStripeEvent } from "@/lib/providers/payments/stripe";
import { applyWebhookPayment } from "@/lib/services/payments";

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
    if (session.payment_status === "paid" && session.metadata?.orderId && session.amount_total) {
      await applyWebhookPayment(await storeFor({ orderIds: [session.metadata.orderId], webhookKeys: [`stripe:${event.id}`] }), {
        provider: "stripe",
        eventId: event.id,
        orderId: session.metadata.orderId,
        amountCents: session.amount_total,
        currency: session.currency ?? "",
        externalId: session.id,
      });
    }
  }
  return NextResponse.json({ received: true });
}
