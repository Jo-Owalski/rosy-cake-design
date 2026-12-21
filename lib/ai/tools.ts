import { tool } from "ai";
import { z } from "zod";
import type { DataStore } from "@/lib/db/store";
import type { Scope } from "@/lib/db/repos/unit-of-work";
import { checkRequestedDate } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";
import { ORDER_STATUS_LABEL } from "@/lib/domain/orders";
import { createRequest, serviceOf } from "@/lib/services/orders";
import { unitsBooked } from "@/lib/services/capacity";

/**
 * Assistant tools (pattern from vercel/ai-chatbot lib/ai/tools). Every tool is bound
 * server-side to ONE contact: the model can never pass another customer's id, so
 * prompt injection cannot reach other customers' data. Tools read verified data or
 * create drafts only; prices, payments and order states are never set by the model.
 * `load` gives each tool only the data it needs (storeFor in the app; the demo store in tests).
 */
export type LoadData = (scope: Scope) => Promise<DataStore>;
export function assistantTools(load: LoadData, ctx: { contactId: string; conversationId: string; mode: "whatsapp" | "sandbox"; onHumanReview: (reason: string) => Promise<void> }) {
  return {
    getCatalogue: tool({
      description: "List products that can be ordered online with their real starting prices and notice period. Use for any price or menu question.",
      inputSchema: z.object({}),
      execute: async () =>
        (await load({ catalogue: true })).read((s) => ({
          items: s.products
            .filter((p) => p.published && p.pricing === "fixed")
            .map((p) => ({ name: p.name, from: formatCAD(Math.min(...p.variants.map((v) => v.priceCents))), notice: `${p.leadTimeDays ?? s.settings.defaultLeadTimeDays} days`, allergens: p.allergenNote })),
          quoteOnly: s.products.filter((p) => p.published && p.pricing === "quote").map((p) => p.name),
        })),
    }),
    checkDate: tool({
      description: "Check whether a calendar date (YYYY-MM-DD) is open for standard orders.",
      inputSchema: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
      execute: async ({ date }) =>
        (await load({ dates: [date] })).read((s) => {
          const r = checkRequestedDate(date, { leadTimeDays: s.settings.defaultLeadTimeDays, closedWeekdays: s.settings.closedWeekdays, blockedDates: s.settings.blockedDates, maxDaysAhead: s.settings.maxDaysAhead });
          if (!r.ok) return { ok: false, date, reason: r.reason };
          const full = unitsBooked(s, date, new Date()) >= s.settings.dailyCapacity;
          return full ? { ok: false, date, reason: "that date is fully booked." } : { ok: true, date };
        }),
    }),
    getMyOrders: tool({
      description: "Get the status of orders belonging to the customer in this conversation only.",
      inputSchema: z.object({}),
      execute: async () =>
        (await load({ contactIds: [ctx.contactId], contactOrders: true })).read((s) => ({
          orders: s.orders
            .filter((o) => o.contactId === ctx.contactId)
            .slice(-5)
            .map((o) => ({ number: o.number, status: ORDER_STATUS_LABEL[o.status], date: o.requestedDate, payment: o.paymentStatus })),
        })),
    }),
    createDraftRequest: tool({
      description: "Create a draft custom-cake or catering request for the owner to quote. Never state a price.",
      inputSchema: z.object({ kind: z.enum(["custom", "catering"]), description: z.string().min(10).max(1500), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
      execute: async ({ kind, description, date }) => {
        if (ctx.mode === "sandbox") return { number: "(sandbox — not created)" };
        const known = await load({ contactIds: [ctx.contactId], catalogue: true });
        const contact = known.read((s) => s.contacts.find((c) => c.id === ctx.contactId));
        if (!contact) return { error: "unknown contact" };
        const fallbackDate = known.read((s) => {
          const p = s.products.find((x) => serviceOf(s, x.category) === kind);
          const d = new Date(Date.now() + ((p?.leadTimeDays ?? 30) + 1) * 86_400_000);
          return d.toISOString().slice(0, 10);
        });
        try {
          const requestedDate = date ?? fallbackDate;
          const store = await load({ catalogue: true, dates: [requestedDate], contactIds: [contact.id] });
          const r = await createRequest(store, { kind, requestedDate, name: contact.name, phone: contact.phoneE164 ?? undefined, whatsapp: contact.whatsappE164 ?? undefined, email: contact.email ?? undefined, description, fulfillment: "pickup", media: [], source: "whatsapp" });
          return { number: r.number, note: date ? "" : "Date to confirm with the owner" };
        } catch (e) {
          return { error: e instanceof Error ? e.message : "could not create request" };
        }
      },
    }),
    requestHumanReview: tool({
      description: "Hand the conversation to the owner. Use for complaints, refunds, allergies/dietary questions, custom pricing, or whenever unsure.",
      inputSchema: z.object({ reason: z.string().max(300) }),
      execute: async ({ reason }) => {
        await ctx.onHumanReview(reason);
        return { handedOver: true };
      },
    }),
  };
}
