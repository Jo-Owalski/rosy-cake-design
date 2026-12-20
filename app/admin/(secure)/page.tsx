import Link from "next/link";
import { readState } from "@/lib/data";
import { localDate, formatLocalDate, addDays } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";
import { orderBalance } from "@/lib/services/payments";
import { Card, Empty, PageTitle, StatusBadge } from "@/components/admin";

export const metadata = { title: "Overview" };

export default async function Overview() {
  const today = localDate();
  const d = await readState((s) => {
    const live = s.orders.filter((o) => o.status !== "cancelled");
    const withBal = live.map((o) => ({ o, b: orderBalance(s, o.id), c: s.contacts.find((c) => c.id === o.contactId)! }));
    const month = today.slice(0, 7);
    return {
      upcoming: withBal.filter((x) => x.o.requestedDate >= today && x.o.requestedDate <= addDays(today, 7) && ["confirmed", "in_production", "ready"].includes(x.o.status)).sort((a, b) => a.o.requestedDate.localeCompare(b.o.requestedDate)),
      pendingQuotes: withBal.filter((x) => x.o.status === "requested"),
      outstanding: withBal.filter((x) => x.o.totals && x.b.outstandingCents > 0 && x.o.status !== "fulfilled"),
      attention: withBal.filter((x) => x.o.needsReconciliation),
      revenue: s.payments.filter((p) => p.state === "succeeded" && p.verifiedAt?.slice(0, 7) === month).reduce((t, p) => t + p.amountCents, 0) - s.refunds.filter((r) => r.createdAt.slice(0, 7) === month).reduce((t, r) => t + r.amountCents, 0),
      orderCount: live.filter((o) => o.createdAt.slice(0, 7) === month).length,
    };
  });
  const outstandingTotal = d.outstanding.reduce((t, x) => t + x.b.outstandingCents, 0);
  return (
    <>
      <PageTitle title="Overview"><span className="text-sm text-muted">{formatLocalDate(today)}</span></PageTitle>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Orders this month", String(d.orderCount)],
          ["Verified revenue (month)", formatCAD(d.revenue)],
          ["Outstanding balances", formatCAD(outstandingTotal)],
          ["Requests to quote", String(d.pendingQuotes.length)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-white p-4"><dt className="text-xs text-muted">{k}</dt><dd className="mt-1 font-display text-3xl">{v}</dd></div>
        ))}
      </dl>
      {d.attention.length > 0 && (
        <Card title="Needs your attention" className="mt-6 border-rose">
          <ul className="text-sm">{d.attention.map((x) => <li key={x.o.id}><Link className="underline" href={`/admin/orders/${x.o.id}`}>{x.o.number}</Link> — payment needs reconciliation</li>)}</ul>
        </Card>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Next 7 days">
          {d.upcoming.length ? (
            <ul className="divide-y divide-line text-sm">
              {d.upcoming.map(({ o, c, b }) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/admin/orders/${o.id}`} className="min-w-0"><span className="font-medium">{formatLocalDate(o.requestedDate)}</span> · {c.name} <span className="text-muted">({o.fulfillment})</span></Link>
                  <span className="flex shrink-0 items-center gap-2">{b.outstandingCents > 0 && <span className="text-xs text-rose-deep">{formatCAD(b.outstandingCents)} due</span>}<StatusBadge status={o.status} /></span>
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing scheduled in the next week.</Empty>}
        </Card>
        <Card title="Requests waiting for a quote">
          {d.pendingQuotes.length ? (
            <ul className="divide-y divide-line text-sm">
              {d.pendingQuotes.map(({ o, c }) => (
                <li key={o.id} className="py-2.5"><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.number}</Link> · {c.name} · {formatLocalDate(o.requestedDate)} <span className="text-xs text-muted">via {o.source}</span><p className="truncate text-muted">{o.description}</p></li>
              ))}
            </ul>
          ) : <Empty>No pending requests.</Empty>}
        </Card>
      </div>
    </>
  );
}
