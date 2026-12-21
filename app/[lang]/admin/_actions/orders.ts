"use server";

import { z } from "zod";
import { phoneFormFields, refineWhatsapp, whatsappInput } from "@/lib/domain/phone";
import { runAdmin } from "@/lib/admin/run";
import { newOrderScope, storeFor } from "@/lib/db/repos";
import { DomainError } from "@/lib/services/common";
import { createQuote, createRequest, transitionOrder } from "@/lib/services/orders";
import { recordManualPayment, refundPayment } from "@/lib/services/payments";
import { issueDocument } from "@/lib/services/invoices";
import { getPaymentProvider } from "@/lib/providers";
import { dollarsToCents } from "@/lib/domain/money";
import { ORDER_STATUSES } from "@/lib/domain/orders";

const back = (id: string) => `/admin/orders/${id}`;

export async function transitionAction(orderId: string, form: FormData) {
  const to = z.enum(ORDER_STATUSES).parse(form.get("to"));
  const override = form.get("override") === "on";
  return runAdmin(back(orderId), async (actor) => transitionOrder(await storeFor({ orderIds: [orderId] }), { orderId, to, actor, override }), "Status updated");
}

export async function quoteAction(orderId: string, form: FormData) {
  return runAdmin(back(orderId), async (actor) => {
    const lines = String(form.get("lines") ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [description, amount] = l.split("|").map((x) => x.trim());
        if (!description || !amount) throw new DomainError("Write each line as: description | amount");
        return { description, amountCents: dollarsToCents(amount) };
      });
    const depositPct = Number(form.get("depositPct") || 0);
    await createQuote(await storeFor({ orderIds: [orderId] }), {
      orderId,
      lines,
      notes: String(form.get("notes") ?? ""),
      depositBps: depositPct ? Math.round(depositPct * 100) : undefined,
      validDays: Number(form.get("validDays") || 0) || undefined,
      actor,
    });
  }, "Quote saved. The customer sees it on their tracking page.");
}

/** Owner-verified Interac / cash only. A customer saying "I paid" never reaches this path. */
export async function paymentAction(orderId: string, form: FormData) {
  return runAdmin(back(orderId), async (actor) => {
    const method = z.enum(["interac", "cash"]).parse(form.get("method"));
    if (form.get("verified") !== "on") throw new DomainError("Confirm you have seen the funds before recording the payment.");
    await recordManualPayment(await storeFor({ orderIds: [orderId] }), { orderId, method, amountCents: dollarsToCents(String(form.get("amount") ?? "")), reference: String(form.get("reference") ?? ""), actor });
  }, "Payment recorded");
}

export async function refundAction(orderId: string, form: FormData) {
  return runAdmin(back(orderId), async (actor) => {
    const paymentId = String(form.get("paymentId"));
    const provider = await getPaymentProvider();
    return refundPayment(await storeFor({ paymentIds: [paymentId] }), { attemptId: String(form.get("attempt") ?? "") || undefined, providerRefund: provider.name === "stripe" ? (r) => provider.refund(r) : undefined, paymentId, amountCents: dollarsToCents(String(form.get("amount") ?? "")), reason: String(form.get("reason") ?? ""), actor });
  }, (r) => ((r as { viaProvider?: boolean } | undefined)?.viaProvider ? "Refund sent to Stripe and recorded in the ledger." : "Refund recorded in the ledger. Send the money back through Stripe or Interac yourself."));
}

const DOC_KINDS = ["quote", "invoice", "receipt", "final_invoice"] as const;
export async function documentAction(orderId: string, form: FormData) {
  const kind = z.enum(DOC_KINDS).parse(form.get("kind"));
  const paymentId = String(form.get("paymentId") ?? "") || undefined;
  return runAdmin(back(orderId), async (actor) => issueDocument(await storeFor({ orderIds: [orderId] }), { orderId, kind, paymentId, actor }), "Document issued. It is now frozen and visible to the customer.");
}

const manualSchema = z.object({
  kind: z.enum(["custom", "catering"]),
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  name: z.string().trim().min(2).max(80),
  ...phoneFormFields,
  email: z.string().max(120).optional(),
  description: z.string().trim().min(5).max(3000),
  source: z.enum(["manual", "whatsapp"]).default("manual"),
  fulfillment: z.enum(["pickup", "delivery"]).default("pickup"),
  deliveryAddress: z.string().trim().max(200).optional(),
  locale: z.enum(["en", "fr"]).default("en"),
}).superRefine(refineWhatsapp);

export async function manualOrderAction(form: FormData) {
  return runAdmin("/admin/orders", async () => {
    const d = manualSchema.parse(Object.fromEntries(form));
    const whatsapp = whatsappInput(d);
    await createRequest(await storeFor(await newOrderScope({ ...d, whatsapp })), { ...d, whatsapp, email: d.email || undefined, fulfillment: d.fulfillment, deliveryAddress: d.deliveryAddress || undefined, media: [], source: d.source });
  }, "Order entered");
}
