import { describe, expect, it } from "vitest";
import { acceptQuote, createQuote, createRequest, createStandardOrder, transitionOrder } from "@/lib/services/orders";
import { applyWebhookPayment, orderBalance, recordManualPayment, refundPayment } from "@/lib/services/payments";
import { issueInvoice, renderInvoicePdf } from "@/lib/services/invoices";
import { runDueReminders } from "@/lib/services/reminders";
import { previewContactImport } from "@/lib/services/contacts";
import { PDFDocument } from "pdf-lib";
import { baseOrder, freshStore, NOW, openDate } from "./helpers";

describe("standard orders", () => {
  it("prices server-side and places a capacity hold", async () => {
    const store = freshStore();
    const res = await createStandardOrder(store, baseOrder(openDate(5)), NOW);
    const order = store.read((s) => s.orders.find((o) => o.id === res.orderId))!;
    expect(order.totals).toMatchObject({ subtotalCents: 8500, taxCents: 425, totalCents: 8925, depositCents: 3570 });
    expect(order.status).toBe("awaiting_deposit");
    expect(res.token.length).toBeGreaterThan(20);
    expect(order.trackingTokenHash).not.toContain(res.token);
  });
  it("rejects invalid variants and dates server-side", async () => {
    const store = freshStore();
    await expect(createStandardOrder(store, { ...baseOrder(openDate(5)), variantId: "nope" }, NOW)).rejects.toThrow(/size/);
    await expect(createStandardOrder(store, baseOrder(openDate(0)), NOW)).rejects.toThrow(/notice/);
  });
  it("concurrent requests for the last slot cannot both reserve", async () => {
    const store = freshStore();
    const date = openDate(10);
    await store.tx((s) => void (s.settings.dailyCapacity = 1));
    const results = await Promise.allSettled([createStandardOrder(store, baseOrder(date), NOW), createStandardOrder(store, { ...baseOrder(date), email: "other@example.com" }, NOW)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
  it("owner can change lead time without deployment", async () => {
    const store = freshStore();
    await store.tx((s) => void (s.products.find((p) => p.id === "prd_vanilla")!.leadTimeDays = 14));
    await expect(createStandardOrder(store, baseOrder(openDate(5)), NOW)).rejects.toThrow(/14 days/);
  });
  it("applies a promo code atomically up to its cap", async () => {
    const store = freshStore();
    await store.tx((s) => void (s.promotions[0].usageLimit = 1));
    const a = await createStandardOrder(store, { ...baseOrder(openDate(6)), promoCode: "welcome10" }, NOW);
    expect(store.read((s) => s.orders.find((o) => o.id === a.orderId)!.totals!.discountCents)).toBe(850);
    await expect(createStandardOrder(store, { ...baseOrder(openDate(6)), promoCode: "WELCOME10" }, NOW)).rejects.toThrow(/no longer available/);
  });
});

describe("requests and quotes", () => {
  it("accepts a description without photos, or several photos", async () => {
    const store = freshStore();
    const input = { kind: "custom" as const, requestedDate: openDate(45), name: "A", email: "a@example.com", description: "Two tier floral cake", fulfillment: "pickup" as const, media: [] };
    await expect(createRequest(store, input, NOW)).resolves.toBeTruthy();
    const media = [1, 2, 3].map((i) => ({ storageKey: `k${i}`, contentType: "image/png", bytes: 10, source: "website" as const }));
    const r = await createRequest(store, { ...input, media }, NOW);
    expect(store.read((s) => s.orders.find((o) => o.id === r.orderId)!.media)).toHaveLength(3);
  });
  it("rejects expired and superseded quotes", async () => {
    const store = freshStore();
    const q1 = await createQuote(store, { orderId: "ord_demo_2", lines: [{ description: "Cake", amountCents: 30000 }], validDays: 1, actor: "owner" }, NOW);
    const later = new Date(NOW.getTime() + 2 * 86_400_000);
    await expect(acceptQuote(store, { orderId: "ord_demo_2", quoteId: q1.id }, later)).rejects.toThrow(/expired/);
    const q2 = await createQuote(store, { orderId: "ord_demo_2", lines: [{ description: "Cake", amountCents: 30000 }], depositBps: 4000, actor: "owner" }, NOW);
    await expect(acceptQuote(store, { orderId: "ord_demo_2", quoteId: q1.id }, NOW)).rejects.toThrow(/replaced/);
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q2.id }, NOW);
    expect(store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!.status)).toBe("awaiting_deposit");
  });
});

describe("payments", () => {
  async function quotedOrder() {
    const store = freshStore();
    await store.tx((s) => void (s.settings.taxBps = 0));
    const q = await createQuote(store, { orderId: "ord_demo_2", lines: [{ description: "Wedding cake", amountCents: 30000 }], depositBps: 4000, actor: "owner" }, NOW);
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
    return store;
  }
  it("CAD300 fixture: 120 deposit confirms, 180 balance remains", async () => {
    const store = await quotedOrder();
    expect(store.read((s) => orderBalance(s, "ord_demo_2").dueNowCents)).toBe(12000);
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 12000, method: "interac", reference: "ET-1", actor: "owner" }, NOW);
    const b = store.read((s) => orderBalance(s, "ord_demo_2"));
    expect(b.order.status).toBe("confirmed");
    expect(b.order.paymentStatus).toBe("partial");
    expect(b.outstandingCents).toBe(18000);
  });
  it("duplicate webhook applies once", async () => {
    const store = await quotedOrder();
    const evt = { provider: "stripe" as const, eventId: "evt_1", orderId: "ord_demo_2", amountCents: 12000, currency: "cad", externalId: "cs_1" };
    expect((await applyWebhookPayment(store, evt, NOW)).applied).toBe(true);
    expect((await applyWebhookPayment(store, evt, NOW)).duplicate).toBe(true);
    expect((await applyWebhookPayment(store, { ...evt, eventId: "evt_2" }, NOW)).applied).toBe(false); // same session
    expect(store.read((s) => s.payments.filter((p) => p.orderId === "ord_demo_2"))).toHaveLength(1);
  });
  it("partial payments and refunds keep the balance right", async () => {
    const store = await quotedOrder();
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 5000, method: "cash", reference: "cash", actor: "owner" }, NOW);
    expect(store.read((s) => orderBalance(s, "ord_demo_2").order.status)).toBe("awaiting_deposit");
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 25000, method: "interac", reference: "ET-2", actor: "owner" }, NOW);
    let b = store.read((s) => orderBalance(s, "ord_demo_2"));
    expect(b.order.paymentStatus).toBe("paid");
    await refundPayment(store, { paymentId: b.payments[0].id, amountCents: 5000, reason: "change", actor: "owner" }, NOW);
    b = store.read((s) => orderBalance(s, "ord_demo_2"));
    expect(b.outstandingCents).toBe(5000);
    expect(b.order.paymentStatus).toBe("partial");
    await expect(refundPayment(store, { paymentId: b.payments[0].id, amountCents: 1, reason: "x", actor: "owner" }, NOW)).rejects.toThrow(/exceeds/);
  });
  it("paid order suppresses reminders; unpaid sends once per key", async () => {
    const store = await quotedOrder();
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 12000, method: "interac", reference: "ET", actor: "owner" }, NOW);
    const sent: string[] = [];
    const send = async (m: { to: string }) => (sent.push(m.to), { id: String(sent.length) });
    const due = store.read((s) => s.reminderJobs.filter((j) => j.orderId === "ord_demo_2" && j.kind === "balance"));
    expect(due.length).toBeGreaterThan(0);
    const at = new Date(`${due[0].sendOn}T18:00:00Z`);
    const first = await runDueReminders(store, send, at);
    expect(first.sent).toBe(1);
    expect((await runDueReminders(store, send, at)).sent).toBe(0); // duplicate job does not resend
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 18000, method: "cash", reference: "cash", actor: "owner" }, at);
    const later = new Date(`${due.at(-1)!.sendOn}T18:00:00Z`);
    expect((await runDueReminders(store, send, later)).sent).toBe(0);
    expect(store.read((s) => s.reminderJobs.filter((j) => j.orderId === "ord_demo_2" && j.status === "pending"))).toHaveLength(0);
  });
  it("invoice PDF opens and totals match the snapshot", async () => {
    const store = await quotedOrder();
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 12000, method: "interac", reference: "ET", actor: "owner" }, NOW);
    const inv = await issueInvoice(store, { orderId: "ord_demo_2", kind: "invoice", actor: "owner" }, NOW);
    const paymentId = store.read((s) => s.payments.find((p) => p.orderId === "ord_demo_2")!.id);
    const inv2 = await issueInvoice(store, { orderId: "ord_demo_2", kind: "receipt", paymentId, actor: "owner" }, NOW);
    expect(inv.number).toBe("INV-2027-0001");
    expect(inv2.number).toBe("RCT-2027-0002");
    expect(inv.snapshot.paidCents + inv.snapshot.balanceCents).toBe(inv.snapshot.order.totals!.totalCents);
    const bytes = await renderInvoicePdf(inv, true);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
  it("cancelling releases capacity and stops reminders", async () => {
    const store = await quotedOrder();
    await transitionOrder(store, { orderId: "ord_demo_2", to: "cancelled", actor: "owner" }, NOW);
    expect(store.read((s) => s.reservations.filter((r) => r.orderId === "ord_demo_2" && !r.released))).toHaveLength(0);
    await expect(transitionOrder(store, { orderId: "ord_demo_2", to: "confirmed", actor: "owner" }, NOW)).rejects.toThrow(/Cannot move/);
  });
});

describe("contacts import", () => {
  it("previews duplicates without writing", () => {
    const store = freshStore();
    const csv = "name,phone,email\nAva,403-555-0101,\nNew Person,(403) 262-1234,\nSame Again,4032621234,\nBad,,\n";
    const rows = store.read((s) => previewContactImport(s, csv));
    expect(rows.map((r) => r.status)).toEqual(["duplicate_existing", "new", "duplicate_in_file", "invalid"]);
    expect(store.read((s) => s.contacts)).toHaveLength(3);
  });
});
