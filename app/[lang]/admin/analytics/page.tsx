import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { analytics } from "@/lib/services/analytics";
import { localeTag } from "@/lib/i18n/config";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).analytics.title };
}

/** Bars are plain CSS (no chart library added): a single series, labelled values, accessible table semantics. */
function Bars({ rows, format }: { rows: { label: string; value: number }[]; format: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row" className="w-24 py-1.5 pr-3 text-left font-normal text-muted-foreground">{r.label}</th>
            <td className="py-1.5"><div className="h-5 bg-rose/80" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} aria-hidden /></td>
            <td className="w-28 py-1.5 pl-3 text-right tabular-nums">{format(r.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function Analytics() {
  const a = await readAdminScope({ allOrders: true }, (s) => analytics(s));
  const locale = await getLocale();
  const dict = await getAdminDictionary(locale);
  const t = dict.analytics;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const month = (k: string) => new Date(`${k}-15T12:00:00Z`).toLocaleDateString(localeTag[locale], { month: "short", year: "2-digit" });
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t.revenue}</CardTitle><CardDescription>{t.last6}</CardDescription></CardHeader>
          <CardContent><Bars rows={a.months.map((m) => ({ label: month(m.key), value: m.revenueCents }))} format={formatCAD} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t.orders}</CardTitle><CardDescription>{t.last6Orders}</CardDescription></CardHeader>
          <CardContent><Bars rows={a.months.map((m) => ({ label: month(m.key), value: m.orders }))} format={String} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t.sources}</CardTitle></CardHeader>
          <CardContent><Bars rows={a.bySource.map(([k, v]) => ({ label: dict.sources[k as keyof typeof dict.sources] ?? k, value: v }))} format={String} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t.best}</CardTitle></CardHeader>
          <CardContent>{a.topProducts.length ? <Bars rows={a.topProducts.map(([k, v]) => ({ label: k.length > 14 ? `${k.slice(0, 13)}…` : k, value: v }))} format={String} /> : <p className="text-sm text-muted-foreground">{t.noOnline}</p>}</CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{t.pipeline}</CardTitle><CardDescription>{fmt(t.next30, { n: a.next30 })}</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-3">{a.byStatus.map(([k, v]) => <span key={k} className="flex items-center gap-2 text-sm"><StatusBadge status={k} /> {v}</span>)}</CardContent>
        </Card>
      </div>
    </>
  );
}
