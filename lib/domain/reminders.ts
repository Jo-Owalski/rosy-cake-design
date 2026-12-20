import { addDays } from "./dates";

export interface ReminderPlanItem {
  key: string;
  orderId: string;
  kind: "deposit" | "balance";
  channel: "email" | "whatsapp";
  sendOn: string; // local date
}

/** Unique logical key prevents duplicate sends: order/deadline/offset/channel. */
export function planReminders(input: {
  orderId: string;
  kind: "deposit" | "balance";
  dueDate: string;
  offsetsDays: number[];
  channels: ("email" | "whatsapp")[];
  today: string;
}): ReminderPlanItem[] {
  const items: ReminderPlanItem[] = [];
  for (const offset of input.offsetsDays) {
    const sendOn = addDays(input.dueDate, -offset);
    if (sendOn < input.today) continue;
    for (const channel of input.channels) {
      items.push({
        key: `${input.orderId}:${input.kind}:${input.dueDate}:${offset}:${channel}`,
        orderId: input.orderId,
        kind: input.kind,
        channel,
        sendOn,
      });
    }
  }
  return items;
}

/** Re-checked immediately before sending. */
export function reminderStillNeeded(order: { status: string; outstandingCents: number; dueDate: string }, job: { dueDate: string }): boolean {
  if (order.status === "cancelled" || order.status === "fulfilled") return false;
  if (order.outstandingCents <= 0) return false;
  if (order.dueDate !== job.dueDate) return false; // rescheduled: obsolete
  return true;
}
