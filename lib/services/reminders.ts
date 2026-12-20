import type { Store } from "@/lib/db/store";
import type { DbState, Order } from "@/lib/db/types";
import { localDate } from "@/lib/domain/dates";
import { outstanding } from "@/lib/domain/payments";
import { planReminders, reminderStillNeeded } from "@/lib/domain/reminders";
import { canSend } from "@/lib/domain/consent";
import { newId } from "./common";

export function scheduleOrderReminders(s: DbState, order: Order, now: Date) {
  if (!order.totals || !order.balanceDueDate) return;
  const contact = s.contacts.find((c) => c.id === order.contactId);
  const channels: ("email" | "whatsapp")[] = [];
  if (contact?.email) channels.push("email");
  // WhatsApp reminders need an approved utility template; enabled in phase 4.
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

type Sender = (msg: { to: string; subject: string; body: string }) => Promise<{ id: string }>;

/** Cron entry point: claim due jobs with a lease, recheck, send, record. Bounded batch and retries. */
export async function runDueReminders(store: Store, send: Sender, now = new Date(), batch = 25) {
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
      return { order, contact, out, dueDate, allowed };
    });
    const needed = ctx.allowed && reminderStillNeeded({ status: ctx.order.status, outstandingCents: ctx.out, dueDate: ctx.dueDate }, job);
    if (!needed || !ctx.contact.email) {
      await store.tx((s) => void (s.reminderJobs.find((j) => j.id === job.id)!.status = "suppressed"));
      results.suppressed++;
      continue;
    }
    try {
      const amount = (ctx.out / 100).toFixed(2);
      await send({
        to: ctx.contact.email,
        subject: `Reminder: ${job.kind} for order ${ctx.order.number}`,
        body: `Hi ${ctx.contact.name}, a ${job.kind} of up to ${amount} CAD is due on ${job.dueDate} for order ${ctx.order.number}.`,
      });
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
