import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Store } from "@/lib/db/store";
import type { Invoice } from "@/lib/db/types";
import { formatCAD } from "@/lib/domain/money";
import { DomainError, newId, audit } from "./common";
import { orderBalance } from "./payments";

/** Issue an invoice/receipt with a unique sequential number and an immutable snapshot. */
export async function issueInvoice(store: Store, input: { orderId: string; kind: "invoice" | "receipt"; actor: string }, now = new Date()) {
  return store.tx((s) => {
    const { order, paidCents, outstandingCents } = orderBalance(s, input.orderId);
    if (!order.totals) throw new DomainError("Price the order before issuing an invoice.");
    const contact = s.contacts.find((c) => c.id === order.contactId)!;
    s.invoiceSeq += 1;
    const year = now.getUTCFullYear();
    const invoice: Invoice = {
      id: newId("inv"),
      number: `${input.kind === "invoice" ? "INV" : "RCT"}-${year}-${String(s.invoiceSeq).padStart(4, "0")}`,
      orderId: order.id,
      kind: input.kind,
      snapshot: {
        order: structuredClone(order),
        contact: structuredClone(contact),
        paidCents,
        balanceCents: outstandingCents,
        business: {
          brand: s.settings.brand,
          address: s.settings.address,
          contactEmail: s.settings.contactEmail,
          contactPhone: s.settings.contactPhone,
          taxLabel: s.settings.taxLabel,
        },
      },
      issuedAt: now.toISOString(),
    };
    s.invoices.push(invoice);
    audit(s, input.actor, "invoice.issue", order.id, { number: invoice.number });
    return invoice;
  });
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Lightweight PDF from the stored snapshot only (re-rendering gives identical numbers). */
export async function renderInvoicePdf(invoice: Invoice, demo: boolean): Promise<Uint8Array> {
  const { order, contact, paidCents, balanceCents, business } = invoice.snapshot;
  const totals = order.totals!;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${invoice.number} — ${business.brand.name}`);
  const page = pdf.addPage([612, 792]);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = hexToRgb(business.brand.colors.ink);
  const rose = hexToRgb(business.brand.colors.rose);
  let y = 740;
  const text = (t: string, x: number, size = 10, font = sans, color = ink) => page.drawText(t, { x, y, size, font, color });

  text(business.brand.name.toUpperCase(), 50, 22, serif, ink);
  y -= 16;
  text("CAKE DESIGN", 52, 9, sans, rose);
  y = 740;
  text(invoice.kind === "invoice" ? "INVOICE" : "RECEIPT", 430, 16, bold, rose);
  y -= 18;
  text(invoice.number, 430);
  y -= 14;
  text(`Issued ${invoice.issuedAt.slice(0, 10)}`, 430);
  y -= 14;
  text(`Order ${order.number}`, 430);
  y = 680;
  text(business.address, 50, 9);
  y -= 12;
  text(`${business.contactEmail} · ${business.contactPhone}`, 50, 9);
  y -= 30;
  text("Bill to", 50, 9, bold);
  y -= 14;
  text(contact.name, 50);
  y -= 12;
  text([contact.email, contact.phoneE164].filter(Boolean).join(" · "), 50, 9);
  y -= 14;
  text(`Date requested: ${order.requestedDate} (${order.fulfillment})`, 50, 9);
  y -= 30;
  page.drawLine({ start: { x: 50, y: y + 12 }, end: { x: 562, y: y + 12 }, thickness: 0.5, color: rose });
  text("Item", 50, 9, bold);
  text("Qty", 400, 9, bold);
  text("Amount", 490, 9, bold);
  y -= 18;
  const lines = order.items.length
    ? order.items.map((i) => ({ label: [i.name, i.variantLabel, i.flavour].filter(Boolean).join(" — "), qty: String(i.quantity), amount: i.lineTotalCents }))
    : (order.quotes.find((q) => q.acceptedAt)?.lines ?? []).map((l) => ({ label: l.description, qty: "1", amount: l.amountCents }));
  for (const l of lines) {
    text(l.label.slice(0, 70), 50);
    text(l.qty, 400);
    text(formatCAD(l.amount), 490);
    y -= 16;
  }
  y -= 10;
  const row = (label: string, value: string, f = sans) => {
    text(label, 360, 10, f);
    text(value, 490, 10, f);
    y -= 16;
  };
  row("Subtotal", formatCAD(totals.subtotalCents));
  if (totals.discountCents) row("Discount", `-${formatCAD(totals.discountCents)}`);
  if (totals.deliveryCents) row("Delivery", formatCAD(totals.deliveryCents));
  row(business.taxLabel, formatCAD(totals.taxCents));
  row("Total", formatCAD(totals.totalCents), bold);
  row("Paid", formatCAD(paidCents));
  row("Balance due", formatCAD(balanceCents), bold);
  if (order.balanceDueDate && balanceCents > 0) row("Due by", order.balanceDueDate);
  y = 80;
  text("Tax treatment and invoice wording are subject to the owner's accounting review.", 50, 8);
  if (demo) {
    y -= 12;
    text("DEMO DOCUMENT — fictional data, not a real invoice.", 50, 9, bold, rose);
  }
  return pdf.save();
}
