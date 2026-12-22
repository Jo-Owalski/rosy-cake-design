import Stripe from "stripe";
import type { CheckoutRequest, PaymentProvider } from "./types";

/** Hosted Checkout for the exact outstanding amount. Payment is applied only from the verified webhook. */
export function stripePaymentProvider(secretKey: string): PaymentProvider {
  const stripe = new Stripe(secretKey);
  return {
    name: "stripe",
    async createCheckoutSession(req: CheckoutRequest) {
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          currency: "cad",
          line_items: [{ quantity: 1, price_data: { currency: "cad", unit_amount: req.amountCents, product_data: { name: req.description } } }],
          metadata: req.kind === "digital" ? { kind: "digital", purchaseId: req.orderId } : { orderId: req.orderId, orderNumber: req.orderNumber },
          payment_intent_data: { metadata: req.kind === "digital" ? { kind: "digital", purchaseId: req.orderId } : { orderId: req.orderId } },
          customer_email: req.customerEmail ?? undefined,
          locale: req.locale === "fr" ? "fr-CA" : "en",
          success_url: req.successUrl,
          cancel_url: req.cancelUrl,
        },
        { idempotencyKey: `${req.orderId}:${req.amountCents}:${Math.floor(Date.now() / 600_000)}` },
      );
      return { url: session.url!, sessionId: session.id };
    },
    async refund(req) {
      const paymentIntent = req.paymentIntentId ?? (await stripe.checkout.sessions.retrieve(req.sessionId)).payment_intent;
      const pi = typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id;
      if (!pi) throw new Error("Stripe: no payment found for this checkout");
      const refund = await stripe.refunds.create({ payment_intent: pi, amount: req.amountCents, metadata: { orderId: req.orderId } }, { idempotencyKey: req.idempotencyKey });
      return { id: refund.id };
    },
  };
}

/** Our order id, from the PaymentIntent metadata set at checkout. */
export async function orderIdForPaymentIntent(secretKey: string, paymentIntentId: string): Promise<string | null> {
  const pi = await new Stripe(secretKey).paymentIntents.retrieve(paymentIntentId);
  return pi.metadata?.orderId ?? null;
}

/** Succeeded refunds of a charge (refunds made in the Stripe dashboard arrive as charge.refunded). */
export async function succeededRefunds(secretKey: string, chargeId: string) {
  const list = await new Stripe(secretKey).refunds.list({ charge: chargeId, limit: 100 });
  return list.data.filter((r) => r.status === "succeeded").map((r) => ({ id: r.id, amountCents: r.amount }));
}

/** Test keys never move real money, so they may be used while real sends are still off. */
export const isStripeTestKey = (key: string) => /^(sk|rk)_test_/.test(key);

export function verifyStripeEvent(secretKey: string, rawBody: string, signature: string, webhookSecret: string) {
  return new Stripe(secretKey).webhooks.constructEvent(rawBody, signature, webhookSecret);
}
