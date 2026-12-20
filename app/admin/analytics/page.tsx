import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { formatCAD } from "@/lib/domain/money";
import { analytics } from "@/lib/services/analytics";

export const metadata = { title: "Analytics" };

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
  const a = await readAdmin((s) => analytics(s));
  const month = (k: string) => new Date(`${k}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", year: "2-digit" });
  return (
    <>
      <PageHeader title="Analytics" description="Revenue counts verified payments only (Stripe webhooks and payments you confirmed), minus refunds." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Verified revenue</CardTitle><CardDescription>Last 6 months</CardDescription></CardHeader>
          <CardContent><Bars rows={a.months.map((m) => ({ label: month(m.key), value: m.revenueCents }))} format={formatCAD} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Orders created</CardTitle><CardDescription>Last 6 months, excluding cancelled</CardDescription></CardHeader>
          <CardContent><Bars rows={a.months.map((m) => ({ label: month(m.key), value: m.orders }))} format={String} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Where orders come from</CardTitle></CardHeader>
          <CardContent><Bars rows={a.bySource.map(([k, v]) => ({ label: k, value: v }))} format={String} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Best sellers (units)</CardTitle></CardHeader>
          <CardContent>{a.topProducts.length ? <Bars rows={a.topProducts.map(([k, v]) => ({ label: k.length > 14 ? `${k.slice(0, 13)}…` : k, value: v }))} format={String} /> : <p className="text-sm text-muted-foreground">No online orders yet.</p>}</CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Pipeline</CardTitle><CardDescription>{a.next30} order(s) due in the next 30 days</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-3">{a.byStatus.map(([k, v]) => <span key={k} className="flex items-center gap-2 text-sm"><StatusBadge status={k} /> {v}</span>)}</CardContent>
        </Card>
      </div>
    </>
  );
}
