export interface CheckoutRequest {
  orderId: string;
  orderNumber: string;
  amountCents: number;
  description: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string | null;
}

export interface PaymentProvider {
  readonly name: "mock" | "stripe";
  createCheckoutSession(req: CheckoutRequest): Promise<{ url: string; sessionId: string }>;
}
