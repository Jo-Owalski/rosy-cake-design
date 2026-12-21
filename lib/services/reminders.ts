import type { DataStore as Store } from "@/lib/db/store";
import type { DbState, Order } from "@/lib/db/types";
import { localDate } from "@/lib/domain/dates";
import { outstanding } from "@/lib/domain/payments";
import { planReminders, reminderStillNeeded } from "@/lib/domain/reminders";
import { canSend } from "@/lib/domain/consent";
import { newId } from "./common";
import { customerLocale, reminderTemplateParams, whatsappTemplateLanguage } from "@/lib/i18n/messages";
import { paymentReminderEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";

export function scheduleOrderReminders(s: DbState, order: Order, now: Date) {
  if (!order.totals || !order.balanceDueDate) return;
  const contact = s.contacts.find((c) => c.id === order.contactId);
  // Channels are an owner setting; each needs the matching contact detail (WhatsApp: the
  // WhatsApp number, never the contact phone). No usable channel but an email → email.
  let channels = s.settings.reminderChannels.filter((c) => (c === "email" ? !!contact?.email : !!contact?.whatsappE164));
  if (!channels.length && contact?.email) channels = ["email"];
  const kind = order.status === "awaiting_deposit" ? "deposit" : "balance";
  const dueDate = kind === "deposit" ? localDate(new Date(order.depositDueAt ?? now)) : order.balanceDueDate;
  const items = planReminders({ orderId: order.id, kind, dueDate, offsetsDays: s.settings.reminderOffsetsDays, channels, today: localDate(now) });
  for (const item of items) {
    if (s.reminderJobs.some((j) => j.key === item.key)) continue; // unique logical key
    s.reminderJobs.push({ id: newId("job"), ...item, dueDate, status: "pending", attempts: 0, leaseUntil: null, lastError: null });
  }
}

export function suppressOrderReminders(s: DbState, orderId: string, kind?: "deposit" | "balance") {
  for (const j of s.reminderJobs)
    if (j.orderId === orderId && (!kind || j.kind === kind) && (j.status === "pending" || j.status === "failed")) j.status = "suppressed";
}

type EmailSender = (msg: { to: string; subject: string; body: string; html?: string }) => Promise<{ id: string }>;
type TemplateSender = (to: string, template: string, params: string[], lang?: string, buttonUrlSuffix?: string) => Promise<{ id: string }>;
export type ReminderSenders = {
  email: EmailSender;
  whatsappTemplate?: TemplateSender;
  /** Signed "Pay now" link for an order: { url } for emails, { token } for the WhatsApp URL button. */
  payLink?: (orderId: string, locale: "en" | "fr") => { url: string; token: string };
};

/** Cron entry point: claim due jobs with a lease, recheck, send, record. Bounded batch and retries. */
export async function runDueReminders(store: Store, sendersOrEmail: ReminderSenders | EmailSender, now = new Date(), batch = 25) {
  const senders: ReminderSenders = typeof sendersOrEmail === "function" ? { email: sendersOrEmail } : sendersOrEmail;
  const today = localDate(now);
  const leaseUntil = new Date(now.getTime() + 5 * 60_000).toISOString();
  const claimed = await store.tx((s) => {
    const due = s.reminderJobs
      .filter((j) => (j.status === "pending" || j.status === "failed" || (j.status === "claimed" && j.leaseUntil! < now.toISOString())) && j.sendOn <= today)
      .slice(0, batch);
    for (const j of due) {
      j.status = "claimed";
      j.leaseUntil = leaseUntil;
      j.attempts += 1;
    }
    return due;
  });
  const results = { sent: 0, suppressed: 0, failed: 0 };
  for (const job of claimed) {
    const ctx = store.read((s) => {
      const order = s.orders.find((o) => o.id === job.orderId)!;
      const contact = s.contacts.find((c) => c.id === order.contactId)!;
      const out = outstanding(order.totals?.totalCents ?? 0, s.payments.filter((p) => p.orderId === order.id), s.refunds.filter((r) => r.orderId === order.id));
      const dueDate = job.kind === "deposit" ? job.dueDate : order.balanceDueDate ?? "";
      const allowed = canSend(s.consentEvents.filter((e) => e.contactId === contact.id), s.suppressions.filter((x) => x.contactId === contact.id).map((x) => x.channel), job.channel, "transactional");
      return { order, contact, out, dueDate, allowed, template: s.settings.whatsappTemplates.paymentReminder, locale: customerLocale(order, contact), interac: Boolean(s.settings.interacEmail?.trim()), footer: footerFrom(s.settings) };
    });
    const needed = ctx.allowed && reminderStillNeeded({ status: ctx.order.status, outstandingCents: ctx.out, dueDate: ctx.dueDate }, job);
    const address = job.channel === "email" ? ctx.contact.email : ctx.contact.whatsappE164;
    if (!needed || !address || (job.channel === "whatsapp" && !senders.whatsappTemplate)) {
      await store.tx((s) => void (s.reminderJobs.find((j) => j.id === job.id)!.status = "suppressed"));
      results.suppressed++;
      continue;
    }
    try {
      // Written in the customer's language (order.locale, else contact.preferredLocale).
      const msg = { kind: job.kind, name: ctx.contact.name, orderNumber: ctx.order.number, amountCents: ctx.out, dueDate: job.dueDate };
      const pay = senders.payLink?.(ctx.order.id, ctx.locale);
      if (job.channel === "email") {
        await senders.email({ to: address, ...paymentReminderEmail(ctx.locale, { ...msg, payUrl: pay?.url, interac: ctx.interac }, ctx.footer) });
      } else {
        // Outside the 24h window WhatsApp requires an approved UTILITY template (never marketing),
        // approved in both languages; the template language follows the customer.
        await senders.whatsappTemplate!(address, ctx.template, reminderTemplateParams(ctx.locale, msg), whatsappTemplateLanguage[ctx.locale], pay?.token);
      }
      await store.tx((s) => void (s.reminderJobs.find((j) => j.id === job.id)!.status = "sent"));
      results.sent++;
    } catch (err) {
      await store.tx((s) => {
        const j = s.reminderJobs.find((x) => x.id === job.id)!;
        j.lastError = err instanceof Error ? err.message.slice(0, 200) : "send failed";
        j.status = j.attempts >= 3 ? "dead" : "failed";
      });
      results.failed++;
    }
  }
  return results;
}
