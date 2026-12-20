import type { DbState } from "@/lib/db/types";
import { addDays, localDate } from "@/lib/domain/dates";

/** Minimal business analytics (PRD): orders, verified revenue, outstanding balances. */
export function analytics(s: Readonly<DbState>, now = new Date()) {
  const months: { key: string; revenueCents: number; orders: number }[] = [];
  const d = new Date(now);
  for (let i = 5; i >= 0; i--) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    months.push({ key: m, revenueCents: 0, orders: 0 });
  }
  for (const p of s.payments) {
    if (p.state !== "succeeded" || !p.verifiedAt) continue; // verified payments only
    const m = months.find((x) => x.key === p.verifiedAt!.slice(0, 7));
    if (m) m.revenueCents += p.amountCents;
  }
  for (const r of s.refunds) {
    const m = months.find((x) => x.key === r.createdAt.slice(0, 7));
    if (m) m.revenueCents -= r.amountCents;
  }
  for (const o of s.orders) {
    if (o.status === "cancelled") continue;
    const m = months.find((x) => x.key === o.createdAt.slice(0, 7));
    if (m) m.orders += 1;
  }
  const byStatus = Object.entries(
    s.orders.reduce<Record<string, number>>((acc, o) => ((acc[o.status] = (acc[o.status] ?? 0) + 1), acc), {}),
  );
  const bySource = Object.entries(s.orders.reduce<Record<string, number>>((acc, o) => ((acc[o.source] = (acc[o.source] ?? 0) + 1), acc), {}));
  const productUnits = new Map<string, number>();
  for (const o of s.orders) for (const i of o.items) productUnits.set(i.name, (productUnits.get(i.name) ?? 0) + i.quantity);
  const today = localDate(now);
  return {
    months,
    byStatus,
    bySource,
    topProducts: [...productUnits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    next30: s.orders.filter((o) => o.status !== "cancelled" && o.requestedDate >= today && o.requestedDate <= addDays(today, 30)).length,
  };
}
