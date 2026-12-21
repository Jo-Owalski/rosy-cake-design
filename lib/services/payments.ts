import type { DataStore as Store } from "@/lib/db/store";
import type { DbState } from "@/lib/db/types";
import { amountDueNow, paidTotal, outstanding, type PaymentMethod } from "@/lib/domain/payments";
import { audit, DomainError, newId } from "./common";
import { firmUpCapacity } from "./capacity";
import { refreshPaymentStatus } from "./orders";
import { scheduleOrderReminders, suppressOrderReminders } from "./reminders";

export function orderBalance(s: Readonly<DbState>, orderId: string) {
  const order = s.orders.find((o) => o.id === orderId);
  if (!order) throw new DomainError("Order not found", "not_found");
  const payments = s.payments.filter((p) => p.orderId === orderId);
  const refunds = s.refunds.filter((r) => r.orderId === orderId);
  const total = order.totals?.totalCents ?? 0;
  const paid = paidTotal(payments, refunds);
  return {
    order,
    payments,
    refunds,
    paidCents: paid,
    outstandingCents: outstanding(total, payments, refunds),
    dueNowCents: order.totals ? amountDueNow(total, order.totals.depositCents, paid) : 0,
  };
}

/** Single entry point for every payment. Idempotent on externalId (Stripe event/session). */
export function applyPaymentInTx(
  s: DbState,
  input: { orderId: string; amountCents: number; method: PaymentMethod; externalId?: string | null; reference?: string | null; actor: string },
  now: Date,
): { applied: boolean; paymentId: string | null } {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) throw new DomainError("Payment amount must be positive.");
  if (input.externalId && s.payments.some((p) => p.externalId === input.externalId)) return { applied: false, paymentId: null };
  const order = s.orders.find((o) => o.id === input.orderId);
  if (!order || !order.totals) throw new DomainError("This order has no confirmed price yet.");
  if (order.status === "cancelled") {
    order.needsReconciliation = true;
    order.history.push({ at: now.toISOString(), actor: "system", event: "Payment received for a cancelled order — needs reconciliation" });
  }
  const id = newId("pay");
  s.payments.push({
    id,
    orderId: order.id,
    amountCents: input.amountCents,
    method: input.method,
    state: "succeeded",
    externalId: input.externalId ?? null,
    reference: input.reference ?? null,
    verifiedAt: now.toISOString(),
    createdAt: now.toISOString(),
  });
  refreshPaymentStatus(s, order);
  const paid = paidTotal(s.payments.filter((p) => p.orderId === order.id), s.refunds.filter((r) => r.orderId === order.id));
  order.history.push({ at: now.toISOString(), actor: input.actor, event: `Payment ${(input.amountCents / 100).toFixed(2)} CAD via ${input.method}` });
  if (order.status === "awaiting_deposit" && paid >= order.totals.depositCents) {
    if (firmUpCapacity(s, order.id, now)) {
      order.status = "confirmed";
      suppressOrderReminders(s, order.id, "deposit");
      order.history.push({ at: now.toISOString(), actor: "system", event: "Deposit received — order confirmed" });
      scheduleOrderReminders(s, order, now);
    } else {
      order.needsReconciliation = true;
      order.history.push({ at: now.toISOString(), actor: "system", event: "Paid after hold expired and the date is full — owner must reconcile" });
    }
  }
  if (paid >= order.totals.totalCents) suppressOrderReminders(s, order.id);
  order.updatedAt = now.toISOString();
  audit(s, input.actor, "payment.apply", order.id, { amountCents: input.amountCents, method: input.method });
  return { applied: true, paymentId: id };
}

/** Interac and cash are only recorded by an authenticated owner after verification. */
export async function recordManualPayment(
  store: Store,
  input: { orderId: string; amountCents: number; method: "interac" | "cash"; reference: string; actor: string },
  now = new Date(),
) {
  if (!input.reference.trim()) throw new DomainError("Add a reference (e-Transfer number or 'cash').");
  return store.tx((s) => applyPaymentInTx(s, { ...input, externalId: null }, now));
}

/** Webhook path: dedupe the provider event, then apply. Safe to call twice. */
export async function applyWebhookPayment(
  store: Store,
  input: { provider: "stripe" | "mock"; eventId: string; orderId: string; amountCents: number; currency: string; externalId: string; paymentIntentId?: string | null },
  now = new Date(),
) {
  return store.tx((s) => {
    const key = `${input.provider}:${input.eventId}`;
    if (s.webhookEvents.some((e) => e.key === key)) return { duplicate: true, applied: false };
    s.webhookEvents.push({ key, receivedAt: now.toISOString() });
    if (input.currency.toLowerCase() !== "cad") throw new DomainError("Unexpected currency");
    // The PaymentIntent id is kept as the reference: refunds and disputes from Stripe point to it.
    const r = applyPaymentInTx(s, { orderId: input.orderId, amountCents: input.amountCents, method: "stripe", externalId: input.externalId, reference: input.paymentIntentId ?? null, actor: input.provider }, now);
    return { duplicate: false, applied: r.applied };
  });
}

/** Checks a refund against what remains refundable on that payment (never more than was paid). */
function checkRefund(s: Readonly<DbState>, paymentId: string, amountCents: number) {
  const payment = s.payments.find((p) => p.id === paymentId && p.state === "succeeded");
  if (!payment) throw new DomainError("Payment not found");
  const already = s.refunds.filter((r) => r.paymentId === payment.id).reduce((sum, r) => sum + r.amountCents, 0);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || already + amountCents > payment.amountCents)
    throw new DomainError("Refund exceeds the amount paid.", "invalid", "amount");
  return { payment, already };
}

/** Card payments are refunded through the provider first; the ledger is written only once it succeeded. */
export type ProviderRefund = (req: { sessionId: string; paymentIntentId: string | null; amountCents: number; orderId: string; idempotencyKey: string }) => Promise<{ id: string }>;

export async function refundPayment(store: Store, input: { paymentId: string; amountCents: number; reason: string; actor: string; providerRefund?: ProviderRefund; /** One id per confirmation dialog opening: same id = same refund at the provider. */ attemptId?: string }, now = new Date()) {
  let externalId: string | null = null;
  const { payment, already } = store.read((s) => checkRefund(s, input.paymentId, input.amountCents));
  if (payment.method === "stripe") {
    if (!input.providerRefund || !payment.externalId) throw new DomainError("Card payments are refunded through Stripe, which is not connected.");
    const res = await input.providerRefund({ sessionId: payment.externalId, paymentIntentId: payment.reference, amountCents: input.amountCents, orderId: payment.orderId, idempotencyKey: input.attemptId && /^[A-Za-z0-9-]{8,64}$/.test(input.attemptId) ? `refund:${payment.id}:${input.attemptId}` : `refund:${payment.id}:${already}:${input.amountCents}` });
    externalId = res.id;
  }
  return store.tx((s) => {
    if (externalId && s.refunds.some((r) => r.externalId === externalId)) return { viaProvider: true }; // already recorded (webhook first)
    checkRefund(s, input.paymentId, input.amountCents);
    s.refunds.push({ id: newId("ref"), orderId: payment.orderId, paymentId: payment.id, amountCents: input.amountCents, reason: input.reason, externalId, createdAt: now.toISOString() });
    const order = s.orders.find((o) => o.id === payment.orderId)!;
    refreshPaymentStatus(s, order);
    order.history.push({ at: now.toISOString(), actor: input.actor, event: `Refund ${(input.amountCents / 100).toFixed(2)} CAD recorded` });
    audit(s, input.actor, "payment.refund", order.id, { amountCents: input.amountCents });
    return { viaProvider: externalId !== null };
  });
}

/**
 * Refunds made in the Stripe dashboard (webhook charge.refunded): recorded once per Stripe refund id,
 * against the card payment of that PaymentIntent.
 */
export async function applyStripeRefunds(store: Store, input: { eventId: string; paymentIntentId: string; refunds: { id: string; amountCents: number }[] }, now = new Date()) {
  return store.tx((s) => {
    const key = `stripe:${input.eventId}`;
    if (s.webhookEvents.some((e) => e.key === key)) return { duplicate: true, recorded: 0 };
    s.webhookEvents.push({ key, receivedAt: now.toISOString() });
    const payment = s.payments.find((p) => p.method === "stripe" && p.reference === input.paymentIntentId);
    if (!payment) return { duplicate: false, recorded: 0 };
    const order = s.orders.find((o) => o.id === payment.orderId)!;
    let recorded = 0;
    for (const r of input.refunds) {
      if (s.refunds.some((x) => x.externalId === r.id)) continue;
      s.refunds.push({ id: newId("ref"), orderId: order.id, paymentId: payment.id, amountCents: r.amountCents, reason: "Refunded in Stripe", externalId: r.id, createdAt: now.toISOString() });
      order.history.push({ at: now.toISOString(), actor: "stripe", event: `Refund ${(r.amountCents / 100).toFixed(2)} CAD made in Stripe` });
      recorded++;
    }
    if (recorded) {
      refreshPaymentStatus(s, order);
      order.updatedAt = now.toISOString();
      audit(s, "stripe", "payment.refund", order.id, { recorded });
    }
    return { duplicate: false, recorded };
  });
}

/** Card disputes (charge.dispute.created / .closed): the order is flagged for the owner until Stripe closes it. */
export async function applyStripeDispute(store: Store, input: { eventId: string; paymentIntentId: string; disputeId: string; status: string; amountCents: number; closed: boolean }, now = new Date()) {
  return store.tx((s) => {
    const key = `stripe:${input.eventId}`;
    if (s.webhookEvents.some((e) => e.key === key)) return { duplicate: true, orderId: null as string | null };
    s.webhookEvents.push({ key, receivedAt: now.toISOString() });
    const payment = s.payments.find((p) => p.method === "stripe" && p.reference === input.paymentIntentId);
    if (!payment) return { duplicate: false, orderId: null as string | null };
    const order = s.orders.find((o) => o.id === payment.orderId)!;
    const amount = (input.amountCents / 100).toFixed(2);
    if (!input.closed) {
      order.paymentStatus = "disputed";
      order.needsReconciliation = true;
      order.history.push({ at: now.toISOString(), actor: "stripe", event: `Card dispute opened (${amount} CAD, ${input.status}): answer it in Stripe` });
    } else {
      order.history.push({ at: now.toISOString(), actor: "stripe", event: `Card dispute closed: ${input.status}` });
      if (input.status === "won") {
        order.paymentStatus = "paid"; // recomputed just below from the ledger
        refreshPaymentStatus(s, order);
      }
    }
    order.updatedAt = now.toISOString();
    audit(s, "stripe", input.closed ? "payment.dispute_closed" : "payment.dispute", order.id, { dispute: input.disputeId, status: input.status });
    return { duplicate: false, orderId: order.id };
  });
}
