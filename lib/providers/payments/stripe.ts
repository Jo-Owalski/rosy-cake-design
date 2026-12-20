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
          metadata: { orderId: req.orderId, orderNumber: req.orderNumber },
          payment_intent_data: { metadata: { orderId: req.orderId } },
          customer_email: req.customerEmail ?? undefined,
          locale: req.locale === "fr" ? "fr-CA" : "en",
          success_url: req.successUrl,
          cancel_url: req.cancelUrl,
        },
        { idempotencyKey: `${req.orderId}:${req.amountCents}:${Math.floor(Date.now() / 600_000)}` },
      );
      return { url: session.url!, sessionId: session.id };
    },
  };
}

export function verifyStripeEvent(secretKey: string, rawBody: string, signature: string, webhookSecret: string) {
  return new Stripe(secretKey).webhooks.constructEvent(rawBody, signature, webhookSecret);
}
