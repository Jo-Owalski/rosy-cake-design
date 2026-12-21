import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { requireAdmin } from "@/lib/auth/admin";
import { addDays, localDate } from "@/lib/domain/dates";
import { orderBalance } from "@/lib/services/payments";
import { localeHref } from "@/lib/i18n/server";
import { fmt, formatDay, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).overview.title };
}

export default async function Overview() {
  const L = await localeHref();
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.overview;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const formatLocalDate = (d: string) => formatDay(d, locale);
  await requireAdmin(); // dynamic (cookies) before reading the clock
  const today = localDate();
  const d = await readAdminScope({ allOrders: true, allConversations: "without-messages" }, (s) => {
    const live = s.orders.filter((o) => o.status !== "cancelled");
    const withBal = live.map((o) => ({ o, b: orderBalance(s, o.id), c: s.contacts.find((c) => c.id === o.contactId)! }));
    const month = today.slice(0, 7);
    return {
      upcoming: withBal.filter((x) => x.o.requestedDate >= today && x.o.requestedDate <= addDays(today, 7) && ["confirmed", "in_production", "ready"].includes(x.o.status)).sort((a, b) => a.o.requestedDate.localeCompare(b.o.requestedDate)),
      pendingQuotes: withBal.filter((x) => x.o.status === "requested"),
      outstanding: withBal.filter((x) => x.o.totals && x.b.outstandingCents > 0 && x.o.status !== "fulfilled"),
      attention: withBal.filter((x) => x.o.needsReconciliation),
      humanChats: s.conversations.filter((c) => c.mode === "human").length,
      revenue: s.payments.filter((p) => p.state === "succeeded" && p.verifiedAt?.slice(0, 7) === month).reduce((t, p) => t + p.amountCents, 0) - s.refunds.filter((r) => r.createdAt.slice(0, 7) === month).reduce((t, r) => t + r.amountCents, 0),
      orderCount: live.filter((o) => o.createdAt.slice(0, 7) === month).length,
      demo: s.settings.isDemoData,
    };
  });
  const outstandingTotal = d.outstanding.reduce((t, x) => t + x.b.outstandingCents, 0);
  const stats: [string, string, string?][] = [
    [t.ordersMonth, String(d.orderCount)],
    [t.revenue, formatCAD(d.revenue), t.revenueHint],
    [t.outstanding, formatCAD(outstandingTotal)],
    [t.toQuote, String(d.pendingQuotes.length)],
  ];
  return (
    <>
      <PageHeader title={t.title} description={`${formatLocalDate(today)}${d.demo ? ` · ${a.common.demoData}` : ""}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([k, v, hint]) => (
          <Card key={k} className="gap-1 py-4">
            <CardHeader className="px-4"><CardDescription>{k}</CardDescription><CardTitle className="font-display text-3xl font-medium">{v}</CardTitle></CardHeader>
            {hint && <CardContent className="px-4 text-xs text-muted-foreground">{hint}</CardContent>}
          </Card>
        ))}
      </div>
      {(d.attention.length > 0 || d.humanChats > 0) && (
        <Card className="mt-6 border-berry/40">
          <CardHeader><CardTitle>{t.attention}</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {d.attention.map((x) => <li key={x.o.id}><Link className="underline" href={L(`/admin/orders/${x.o.id}`)}>{x.o.number}</Link>: {t.reconcile}</li>)}
              {d.humanChats > 0 && <li><Link className="underline" href={L("/admin/conversations?mode=human")}>{fmt(t.chats, { n: d.humanChats })}</Link> {t.chatsWaiting}</li>}
            </ul>
          </CardContent>
        </Card>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t.next7}</CardTitle></CardHeader>
          <CardContent>
            {d.upcoming.length ? (
              <ul className="divide-y divide-line text-sm">
                {d.upcoming.map(({ o, c, b }) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link href={L(`/admin/orders/${o.id}`)} className="min-w-0 truncate"><span className="font-medium">{formatLocalDate(o.requestedDate)}</span> · {c.name} <span className="text-muted-foreground">({a.fulfillment[o.fulfillment]})</span></Link>
                    <span className="flex shrink-0 items-center gap-2">{b.outstandingCents > 0 && <span className="text-xs text-rose-deep">{fmt(a.common.due, { amount: formatCAD(b.outstandingCents) })}</span>}<StatusBadge status={o.status} /></span>
                  </li>
                ))}
              </ul>
            ) : <Empty>{t.nothingNext}</Empty>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t.waitingQuote}</CardTitle></CardHeader>
          <CardContent>
            {d.pendingQuotes.length ? (
              <ul className="divide-y divide-line text-sm">
                {d.pendingQuotes.map(({ o, c }) => (
                  <li key={o.id} className="py-2.5"><Link href={L(`/admin/orders/${o.id}`)} className="font-medium hover:underline">{o.number}</Link> · {c.name} · {formatLocalDate(o.requestedDate)} <span className="text-xs text-muted-foreground">{fmt(a.common.via, { source: a.sources[o.source] })}</span><p className="truncate text-muted-foreground">{o.description}</p></li>
                ))}
              </ul>
            ) : <Empty>{t.noPending}</Empty>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
