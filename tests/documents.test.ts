import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { acceptQuote, createQuote } from "@/lib/services/orders";
import { recordManualPayment } from "@/lib/services/payments";
import { issueDocument, renderInvoicePdf } from "@/lib/services/invoices";
import { runDueReminders } from "@/lib/services/reminders";
import { freshStore, NOW } from "./helpers";

async function quoted() {
  const store = freshStore();
  await store.tx((s) => void (s.settings.taxBps = 0)); // round numbers: deposit 40% of 300 = 120
  const q = await createQuote(store, { orderId: "ord_demo_2", lines: [{ description: "Wedding cake", amountCents: 30000 }], depositBps: 4000, actor: "owner" }, NOW);
  return { store, q };
}

describe("PDF documents (pdf-lib only)", () => {
  it("quotation, invoice, receipt per payment and final paid invoice, uniquely numbered", async () => {
    const { store, q } = await quoted();
    const quote = await issueDocument(store, { orderId: "ord_demo_2", kind: "quote", actor: "owner" }, NOW);
    expect(quote.number).toMatch(/^QUO-/);
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
    const total = store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!.totals!.totalCents);
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 12000, method: "interac", reference: "ET-1", actor: "owner" }, NOW);
    await expect(issueDocument(store, { orderId: "ord_demo_2", kind: "final_invoice", actor: "owner" }, NOW)).rejects.toThrow(/balance/);
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 5000, method: "cash", reference: "cash", actor: "owner" }, NOW);
    const [p1, p2] = store.read((s) => s.payments.filter((p) => p.orderId === "ord_demo_2"));
    const r1 = await issueDocument(store, { orderId: "ord_demo_2", kind: "receipt", paymentId: p1.id, actor: "owner" }, NOW);
    const r2 = await issueDocument(store, { orderId: "ord_demo_2", kind: "receipt", paymentId: p2.id, actor: "owner" }, NOW);
    await expect(issueDocument(store, { orderId: "ord_demo_2", kind: "receipt", paymentId: "pay_nope", actor: "owner" }, NOW)).rejects.toThrow();
    const inv = await issueDocument(store, { orderId: "ord_demo_2", kind: "invoice", actor: "owner" }, NOW);
    expect(inv.snapshot.paidCents).toBe(17000);
    expect(inv.snapshot.balanceCents).toBe(total - 17000);
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: total - 17000, method: "interac", reference: "ET-3", actor: "owner" }, NOW);
    const final = await issueDocument(store, { orderId: "ord_demo_2", kind: "final_invoice", actor: "owner" }, NOW);
    expect(final.snapshot.balanceCents).toBe(0);
    const numbers = [quote, r1, r2, inv, final].map((d) => d.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    for (const d of [quote, r1, inv, final]) {
      const pdf = await PDFDocument.load(await renderInvoicePdf(d, true));
      expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
    }
  });
  it("issued documents are frozen: later setting changes do not alter the snapshot", async () => {
    const { store, q } = await quoted();
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
    const inv = await issueDocument(store, { orderId: "ord_demo_2", kind: "invoice", actor: "owner" }, NOW);
    const before = JSON.stringify(store.read((s) => s.invoices.find((i) => i.id === inv.id)!.snapshot));
    await store.tx((s) => { s.settings.brand.name = "Renamed"; s.settings.taxLabel = "HST"; });
    expect(JSON.stringify(store.read((s) => s.invoices.find((i) => i.id === inv.id)!.snapshot))).toBe(before);
  });
});

describe("reminders over WhatsApp", () => {
  it("use the approved utility template, never duplicate, and stop once paid", async () => {
    const { store, q } = await quoted();
    await store.tx((s) => void (s.settings.reminderChannels = ["whatsapp"]));
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: 12000, method: "interac", reference: "ET", actor: "owner" }, NOW);
    const jobs = store.read((s) => s.reminderJobs.filter((j) => j.orderId === "ord_demo_2" && j.kind === "balance"));
    expect(jobs.length).toBeGreaterThan(0);
    expect(jobs.every((j) => j.channel === "whatsapp")).toBe(true);
    const calls: { template: string; params: string[] }[] = [];
    const senders = { email: async () => ({ id: "e" }), whatsappTemplate: async (_to: string, template: string, params: string[]) => (calls.push({ template, params }), { id: "w" }) };
    const at = new Date(`${jobs[0].sendOn}T18:00:00Z`);
    expect((await runDueReminders(store, senders, at)).sent).toBe(1);
    expect((await runDueReminders(store, senders, at)).sent).toBe(0);
    expect(calls[0].template).toBe(store.read((s) => s.settings.whatsappTemplates.paymentReminder));
    const balance = store.read((s) => s.orders.find((o) => o.id === "ord_demo_2")!.totals!.totalCents) - 12000;
    await recordManualPayment(store, { orderId: "ord_demo_2", amountCents: balance, method: "cash", reference: "cash", actor: "owner" }, at);
    expect((await runDueReminders(store, senders, new Date(`${jobs.at(-1)!.sendOn}T18:00:00Z`))).sent).toBe(0);
  });
});

describe("PDF text safety", () => {
  it("renders customer text with emoji and typographic characters without crashing", async () => {
    const { store, q } = await quoted();
    await store.tx((s) => { s.contacts.find((c) => c.id === "con_noah")!.name = "Zoë “Noah” 🎂 — Sample"; });
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
    const inv = await issueDocument(store, { orderId: "ord_demo_2", kind: "invoice", actor: "owner" }, NOW);
    const pdf = await PDFDocument.load(await renderInvoicePdf(inv, false));
    expect(pdf.getPageCount()).toBe(1);
  });
});
