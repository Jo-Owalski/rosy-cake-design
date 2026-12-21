import { afterEach, describe, expect, it, vi } from "vitest";
import { applyStripeDispute, applyStripeRefunds, applyWebhookPayment, refundPayment } from "@/lib/services/payments";
import { createQuote, acceptQuote } from "@/lib/services/orders";
import { isStripeTestKey } from "@/lib/providers/payments/stripe";
import { freshStore, NOW } from "./helpers";

/** ord_demo_2 priced and accepted, then 120.00 paid by card (mock webhook). */
async function paidByCard() {
  const store = freshStore();
  await store.tx((s) => void (s.settings.taxBps = 0));
  const q = await createQuote(store, { orderId: "ord_demo_2", lines: [{ description: "Wedding cake", amountCents: 30000 }], depositBps: 4000, actor: "owner" }, NOW);
  await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
  await applyWebhookPayment(store, { provider: "stripe", eventId: "evt_pay", orderId: "ord_demo_2", amountCents: 12000, currency: "cad", externalId: "cs_test_1", paymentIntentId: "pi_test_1" }, NOW);
  const payment = store.read((s) => s.payments.find((p) => p.externalId === "cs_test_1")!);
  return { store, payment };
}

describe("card refunds go through Stripe", () => {
  it("the refund is sent to the provider first, with a stable idempotency key, then recorded once", async () => {
    const { store, payment } = await paidByCard();
    expect(payment.reference).toBe("pi_test_1");
    const providerRefund = vi.fn(async () => ({ id: "re_1" }));
    const res = await refundPayment(store, { paymentId: payment.id, amountCents: 5000, reason: "date change", actor: "owner", providerRefund }, NOW);
    expect(res).toEqual({ viaProvider: true });
    expect(providerRefund).toHaveBeenCalledWith(expect.objectContaining({ sessionId: "cs_test_1", paymentIntentId: "pi_test_1", amountCents: 5000, idempotencyKey: `refund:${payment.id}:0:5000` }));
    // Stripe then reports the same refund: not recorded twice.
    await applyStripeRefunds(store, { eventId: "evt_ref", paymentIntentId: "pi_test_1", refunds: [{ id: "re_1", amountCents: 5000 }] }, NOW);
    expect(store.read((s) => s.refunds.filter((r) => r.paymentId === payment.id))).toHaveLength(1);
  });

  it("submitting the same confirmation twice (same attempt id) refunds once at Stripe and once in the ledger", async () => {
    const { store, payment } = await paidByCard();
    const byKey = new Map<string, string>();
    const providerRefund = vi.fn(async (r: { idempotencyKey: string }) => {
      // Stripe returns the same refund for the same idempotency key.
      if (!byKey.has(r.idempotencyKey)) byKey.set(r.idempotencyKey, `re_${byKey.size + 1}`);
      return { id: byKey.get(r.idempotencyKey)! };
    });
    const attemptId = "3f2b8c1e-1111-4222-8333-944455556666";
    await refundPayment(store, { paymentId: payment.id, amountCents: 500, reason: "test", actor: "owner", providerRefund, attemptId }, NOW);
    await refundPayment(store, { paymentId: payment.id, amountCents: 500, reason: "test", actor: "owner", providerRefund, attemptId }, NOW);
    expect(new Set(providerRefund.mock.calls.map((c) => (c[0] as { idempotencyKey: string }).idempotencyKey)).size).toBe(1);
    expect(store.read((s) => s.refunds.filter((r) => r.paymentId === payment.id))).toHaveLength(1);
  });

  it("never refunds more than was paid, and nothing reaches Stripe when it would", async () => {
    const { store, payment } = await paidByCard();
    const providerRefund = vi.fn(async () => ({ id: "re_x" }));
    await expect(refundPayment(store, { paymentId: payment.id, amountCents: 12001, reason: "x", actor: "owner", providerRefund }, NOW)).rejects.toThrow(/exceeds/);
    expect(providerRefund).not.toHaveBeenCalled();
  });

  it("a failed Stripe refund writes nothing in the ledger", async () => {
    const { store, payment } = await paidByCard();
    await expect(refundPayment(store, { paymentId: payment.id, amountCents: 1000, reason: "x", actor: "owner", providerRefund: async () => { throw new Error("Stripe down"); } }, NOW)).rejects.toThrow(/Stripe down/);
    expect(store.read((s) => s.refunds.filter((r) => r.paymentId === payment.id))).toHaveLength(0);
  });

  it("a card payment cannot be refunded in the ledger only when Stripe is not connected", async () => {
    const { store, payment } = await paidByCard();
    await expect(refundPayment(store, { paymentId: payment.id, amountCents: 1000, reason: "x", actor: "owner" }, NOW)).rejects.toThrow(/not connected/);
  });
});

describe("Stripe webhooks: refunds made in Stripe, disputes", () => {
  it("refunds made in the Stripe dashboard are recorded once per refund id and the event once", async () => {
    const { store, payment } = await paidByCard();
    const refunds = [{ id: "re_a", amountCents: 2000 }, { id: "re_b", amountCents: 3000 }];
    expect((await applyStripeRefunds(store, { eventId: "evt_1", paymentIntentId: "pi_test_1", refunds }, NOW)).recorded).toBe(2);
    expect((await applyStripeRefunds(store, { eventId: "evt_1", paymentIntentId: "pi_test_1", refunds }, NOW)).duplicate).toBe(true);
    expect((await applyStripeRefunds(store, { eventId: "evt_2", paymentIntentId: "pi_test_1", refunds: [...refunds, { id: "re_c", amountCents: 1000 }] }, NOW)).recorded).toBe(1);
    expect(store.read((s) => s.refunds.filter((r) => r.paymentId === payment.id).reduce((n, r) => n + r.amountCents, 0))).toBe(6000);
  });

  it("a dispute flags the order until Stripe closes it; won restores the payment status", async () => {
    const { store } = await paidByCard();
    const before = store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!.paymentStatus);
    await applyStripeDispute(store, { eventId: "evt_d1", paymentIntentId: "pi_test_1", disputeId: "dp_1", status: "needs_response", amountCents: 12000, closed: false }, NOW);
    let order = store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!);
    expect(order.paymentStatus).toBe("disputed");
    expect(order.needsReconciliation).toBe(true);
    // A later payment does not hide the open dispute.
    await applyWebhookPayment(store, { provider: "stripe", eventId: "evt_pay2", orderId: "ord_demo_2", amountCents: 1000, currency: "cad", externalId: "cs_test_2", paymentIntentId: "pi_test_2" }, NOW);
    expect(store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!.paymentStatus)).toBe("disputed");
    await applyStripeDispute(store, { eventId: "evt_d2", paymentIntentId: "pi_test_1", disputeId: "dp_1", status: "won", amountCents: 12000, closed: true }, NOW);
    order = store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!);
    expect(order.paymentStatus).not.toBe("disputed");
    expect(before).not.toBe("disputed");
  });
});

describe("Stripe test keys", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("only test keys may be used before real sends are on", () => {
    expect(isStripeTestKey("sk_test_abc")).toBe(true);
    expect(isStripeTestKey("rk_test_abc")).toBe(true);
    expect(isStripeTestKey("sk_live_abc")).toBe(false);
  });
});
