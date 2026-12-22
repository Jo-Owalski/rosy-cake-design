export interface CheckoutRequest {
  orderId: string;
  orderNumber: string;
  amountCents: number;
  description: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string | null;
  /** Customer language for the hosted page. */
  locale?: "en" | "fr";
  /** "digital": a recipe-book purchase (orderId is then the purchase id). */
  kind?: "order" | "digital";
}

export interface RefundRequest {
  /** Our payment's provider ids: the Checkout Session id and, when known, the PaymentIntent id. */
  sessionId: string;
  paymentIntentId?: string | null;
  amountCents: number;
  orderId: string;
  /** Same key for the same refund attempt: a double click never refunds twice. */
  idempotencyKey: string;
}

export interface PaymentProvider {
  readonly name: "mock" | "stripe";
  createCheckoutSession(req: CheckoutRequest): Promise<{ url: string; sessionId: string }>;
  /** Sends a refund to the provider; the ledger is written only after it succeeds. */
  refund(req: RefundRequest): Promise<{ id: string }>;
}
