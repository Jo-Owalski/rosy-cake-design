import type { Cents } from "./money";
import type { PaymentStatus } from "./orders";

export type PaymentMethod = "stripe" | "interac" | "cash";
export type PaymentState = "pending" | "succeeded" | "failed";

export interface PaymentRecord {
  id: string;
  orderId: string;
  amountCents: Cents;
  method: PaymentMethod;
  state: PaymentState;
  externalId: string | null;
  reference: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  orderId: string;
  paymentId: string;
  amountCents: Cents;
  reason: string;
  /** Provider refund id (Stripe re_…), so a refund made in the dashboard and reported by the webhook is recorded once. */
  externalId?: string | null;
  createdAt: string;
}

export function paidTotal(payments: PaymentRecord[], refunds: RefundRecord[] = []): Cents {
  const paid = payments.filter((p) => p.state === "succeeded").reduce((s, p) => s + p.amountCents, 0);
  const refunded = refunds.reduce((s, r) => s + r.amountCents, 0);
  return paid - refunded;
}

export function outstanding(totalCents: Cents, payments: PaymentRecord[], refunds: RefundRecord[] = []): Cents {
  return Math.max(0, totalCents - paidTotal(payments, refunds));
}

export function derivePaymentStatus(totalCents: Cents, payments: PaymentRecord[], refunds: RefundRecord[] = [], disputed = false): PaymentStatus {
  if (disputed) return "disputed";
  const gross = payments.filter((p) => p.state === "succeeded").reduce((s, p) => s + p.amountCents, 0);
  const net = paidTotal(payments, refunds);
  if (gross > 0 && net <= 0 && refunds.length) return "refunded";
  if (net <= 0) return "unpaid";
  if (net >= totalCents) return "paid";
  return "partial";
}

/** Amount the customer should pay next: deposit first, then the balance. */
export function amountDueNow(totalCents: Cents, depositCents: Cents, paid: Cents): Cents {
  if (paid < depositCents) return depositCents - paid;
  return Math.max(0, totalCents - paid);
}
