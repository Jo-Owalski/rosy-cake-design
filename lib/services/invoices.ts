import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from "pdf-lib";
import type { DataStore as Store } from "@/lib/db/store";
import type { Invoice } from "@/lib/db/types";
import { documentLabels } from "@/lib/i18n/documents";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { DomainError, newId, audit } from "./common";
import { orderBalance } from "./payments";

type Kind = Invoice["kind"];
const PREFIX: Record<Kind, string> = { quote: "QUO", invoice: "INV", receipt: "RCT", final_invoice: "INV" };

/**
 * Issue a financial document with a unique sequential number and an immutable snapshot.
 * Issued documents are never edited: corrections are made by issuing a new document.
 */
export async function issueDocument(
  store: Store,
  input: { orderId: string; kind: Kind; paymentId?: string; actor: string },
  now = new Date(),
) {
  return store.tx((s) => {
    const { order, paidCents, outstandingCents, payments, refunds } = orderBalance(s, input.orderId);
    const quote = order.quotes.filter((q) => !q.superseded).at(-1) ?? null;
    if (input.kind === "quote" && !quote) throw new DomainError("Create a quote first.");
    if (input.kind !== "quote" && !order.totals) throw new DomainError("Price the order before issuing an invoice.");
    if (input.kind === "final_invoice" && outstandingCents > 0) throw new DomainError("A final invoice needs the balance fully paid.");
    if (input.kind === "receipt" && !payments.some((p) => p.id === input.paymentId)) throw new DomainError("Choose the payment to acknowledge.");
    const contact = s.contacts.find((c) => c.id === order.contactId)!;
    s.invoiceSeq += 1;
    const invoice: Invoice = {
      id: newId("inv"),
      number: `${PREFIX[input.kind]}-${now.getUTCFullYear()}-${String(s.invoiceSeq).padStart(4, "0")}`,
      orderId: order.id,
      kind: input.kind,
      paymentId: input.kind === "receipt" ? input.paymentId! : null,
      quoteId: input.kind === "quote" ? quote!.id : null,
      snapshot: {
        order: structuredClone(order),
        contact: structuredClone(contact),
        paidCents,
        balanceCents: input.kind === "quote" ? quote!.totals.totalCents : outstandingCents,
        payments: structuredClone(payments),
        refunds: structuredClone(refunds),
        business: {
          brand: structuredClone(s.settings.brand),
          address: s.settings.address,
          contactEmail: s.settings.contactEmail,
          contactPhone: s.settings.contactPhone,
          taxLabel: s.settings.taxLabel,
          taxLabelFr: s.settings.fr?.taxLabel,
          interacEmail: s.settings.interacEmail,
        },
      },
      issuedAt: now.toISOString(),
    };
    s.invoices.push(invoice);
    audit(s, input.actor, "document.issue", order.id, { number: invoice.number, kind: input.kind });
    return invoice;
  });
}

/** Back-compat wrapper used by earlier code paths. */
export const issueInvoice = (store: Store, input: { orderId: string; kind: "invoice" | "receipt"; actor: string; paymentId?: string }, now = new Date()) =>
  issueDocument(store, input, now);

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

let logoBytes: Uint8Array | null | undefined;
function loadLogo(): Uint8Array | null {
  if (logoBytes !== undefined) return logoBytes;
  try {
    logoBytes = readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "brand", "logo-pdf.png"));
  } catch {
    logoBytes = null;
  }
  return logoBytes;
}

/** Lightweight server-side PDF (pdf-lib only) rendered purely from the stored snapshot. */
const REPLACE: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u2190": "<-", "\u2192": "->", "\u00a0": " ", "\u202f": " " };
/** Standard PDF fonts only cover WinAnsi: map common typography and replace anything else (e.g. emoji) safely. */
function winAnsi(t: string, font: PDFFont) {
  const supported = new Set(font.getCharacterSet());
  return [...t].map((ch) => REPLACE[ch] ?? (supported.has(ch.codePointAt(0)!) ? ch : "?")).join("");
}

export async function renderInvoicePdf(invoice: Invoice, demo: boolean): Promise<Uint8Array> {
  const { order, contact, paidCents, balanceCents, business } = invoice.snapshot;
  const payments = invoice.snapshot.payments ?? [];
  const quote = invoice.quoteId ? order.quotes.find((q) => q.id === invoice.quoteId) ?? null : null;
  const totals = quote ? quote.totals : order.totals!;
  // Documents print in the order's language (fallback: the customer's saved language, then English).
  const locale = order.locale ?? contact.preferredLocale ?? "en";
  const L = documentLabels[locale];
  const formatCAD = (cents: number) => formatMoney(cents, locale);
  const taxLabel = locale === "fr" && business.taxLabelFr ? business.taxLabelFr : business.taxLabel;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${invoice.number} — ${business.brand.name}`);
  pdf.setCreator(business.brand.name);
  const page = pdf.addPage([612, 792]);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = hexToRgb(business.brand.colors.ink);
  const rose = hexToRgb(business.brand.colors.rose);
  const muted = rgb(0.42, 0.38, 0.36);
  const logo = loadLogo();
  let img: PDFImage | null = null;
  if (logo) img = await pdf.embedPng(logo);

  let y = 742;
  const text = (t: string, x: number, size = 10, font = sans, color = ink) => page.drawText(winAnsi(t, font), { x, y, size, font, color });
  if (img) page.drawImage(img, { x: 48, y: 676, width: 84, height: 84 });
  y = 742;
  text(L.title[invoice.kind], 360, 15, bold, rose);
  y -= 18; text(fmt(L.number, { number: invoice.number }), 360);
  y -= 14; text(fmt(L.issued, { date: invoice.issuedAt.slice(0, 10) }), 360);
  y -= 14; text(fmt(L.order, { number: order.number }), 360);
  if (quote) { y -= 14; text(fmt(L.quoteVersion, { version: quote.version, date: quote.expiresAt.slice(0, 10) }), 360, 9); }
  y = 662;
  text(business.brand.name, 48, 13, serif);
  y -= 13; text(business.address.slice(0, 95), 48, 8.5, sans, muted);
  y -= 11; text(`${business.contactEmail} · ${business.contactPhone}`, 48, 8.5, sans, muted);
  y -= 30; text(L.customer, 48, 9, bold);
  y -= 13; text(contact.name, 48);
  y -= 12; text([contact.email, contact.phoneE164].filter(Boolean).join(" · "), 48, 9);
  y -= 12; text(`${fmt(L.on, { method: order.fulfillment === "delivery" ? L.delivery : L.pickup, date: order.requestedDate })}${order.deliveryAddress ? ` — ${order.deliveryAddress.slice(0, 60)}` : ""}`, 48, 9);
  y -= 28;
  page.drawLine({ start: { x: 48, y: y + 12 }, end: { x: 564, y: y + 12 }, thickness: 0.6, color: rose });
  text(L.description, 48, 9, bold); text(L.qty, 400, 9, bold); text(L.amount, 480, 9, bold);
  y -= 18;
  const lines = quote
    ? quote.lines.map((l) => ({ label: l.description, qty: "1", amount: l.amountCents }))
    : order.items.length
      ? order.items.map((i) => ({ label: [i.name, i.variantLabel, i.flavour].filter(Boolean).join(" — "), qty: String(i.quantity), amount: i.lineTotalCents }))
      : (order.quotes.find((q) => q.acceptedAt)?.lines ?? []).map((l) => ({ label: l.description, qty: "1", amount: l.amountCents }));
  for (const l of lines.slice(0, 18)) {
    text(l.label.slice(0, 68), 48); text(l.qty, 400); text(formatCAD(l.amount), 480);
    y -= 15;
  }
  y -= 8;
  const row = (label: string, value: string, f = sans) => { text(label, 340, 10, f); text(value, 480, 10, f); y -= 15; };
  row(L.subtotal, formatCAD(totals.subtotalCents));
  if (totals.discountCents) row(L.discount, `-${formatCAD(totals.discountCents)}`);
  if (totals.deliveryCents) row(L.deliveryFee, formatCAD(totals.deliveryCents));
  row(taxLabel, formatCAD(totals.taxCents));
  row(L.total, formatCAD(totals.totalCents), bold);
  row(L.deposit, formatCAD(totals.depositCents));
  if (invoice.kind !== "quote") {
    row(L.paid, formatCAD(paidCents));
    row(L.balance, formatCAD(balanceCents), bold);
    if (order.balanceDueDate && balanceCents > 0) row(L.balanceBy, order.balanceDueDate);
    row(L.paymentStatus, L.status[order.paymentStatus], bold);
  }
  if (payments.length && invoice.kind !== "quote") {
    y -= 10; text(L.paymentsReceived, 48, 9, bold); y -= 13;
    for (const p of payments.filter((p) => p.state === "succeeded").slice(0, 8)) {
      const mark = invoice.paymentId === p.id ? `  ${L.thisReceipt}` : "";
      text(`${(p.verifiedAt ?? p.createdAt).slice(0, 10)} · ${L.methods[p.method] ?? p.method} · ${formatCAD(p.amountCents)}${p.reference ? ` · ${L.ref} ${p.reference}` : ""}${mark}`, 48, 9);
      y -= 12;
    }
  }
  if (invoice.kind !== "final_invoice" && balanceCents > 0 && "interacEmail" in business) {
    y -= 8; text(fmt(L.interac, { email: business.interacEmail ?? "", order: order.number }), 48, 8.5, sans, muted);
  }
  y = 70;
  text(L.review, 48, 7.5, sans, muted);
  if (demo) { y -= 12; text(L.demo, 48, 9, bold, rose); }
  return pdf.save({ useObjectStreams: true });
}
