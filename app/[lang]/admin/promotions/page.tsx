import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { createPromotionAction, promotionToggleAction } from "../_actions/customers";
import { formatMoney, formatPercentBps } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).promotions.title };
}

export default async function Promotions() {
  const promos = await readAdmin((s) => s.promotions);
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.promotions;
  const formatCAD = (c: number) => formatMoney(c, locale);
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <div className="border border-line bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>{a.common.name}</TableHead><TableHead>{t.code}</TableHead><TableHead>{t.discount}</TableHead><TableHead>{t.minimum}</TableHead><TableHead>{t.used}</TableHead><TableHead>{t.dates}</TableHead><TableHead>{a.common.status}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {promos.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.name}</TableCell>
                <TableCell className="font-mono text-xs">{p.code ?? t.automatic}</TableCell>
                <TableCell>{p.kind === "percent" ? `${formatPercentBps(p.value, locale)}${locale === "fr" ? "\u00a0%" : "%"}` : formatCAD(p.value)}</TableCell>
                <TableCell>{formatCAD(p.minSpendCents)}</TableCell>
                <TableCell>{p.usageCount}{p.usageLimit ? ` / ${p.usageLimit}` : ""}</TableCell>
                <TableCell className="text-xs">{p.startsAt?.slice(0, 10) ?? "–"} → {p.endsAt?.slice(0, 10) ?? "–"}</TableCell>
                <TableCell><StatusBadge status={p.active ? "active" : "paused"} /></TableCell>
                <TableCell><form action={promotionToggleAction.bind(null, p.id)}><Button size="sm" variant="ghost">{p.active ? t.pause : t.activate}</Button></form></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Card className="mt-8">
        <CardHeader><CardTitle>{t.new}</CardTitle></CardHeader>
        <CardContent>
          <form action={createPromotionAction} className="grid gap-4 md:grid-cols-4">
            <div className="grid gap-2 md:col-span-2"><Label htmlFor="pn">{a.common.name}</Label><Input id="pn" name="name" required /></div>
            <div className="grid gap-2"><Label htmlFor="pc">{t.code}</Label><Input id="pc" name="code" placeholder="SPRING10" /></div>
            <div className="grid gap-2"><Label htmlFor="pk">{a.common.type}</Label><select id="pk" name="kind" className={selectClass}><option value="percent">{t.percent}</option><option value="fixed">{t.fixed}</option></select></div>
            <div className="grid gap-2"><Label htmlFor="pv">{t.value}</Label><Input id="pv" name="value" required /></div>
            <div className="grid gap-2"><Label htmlFor="pm">{t.minSpend}</Label><Input id="pm" name="minSpend" defaultValue="0" /></div>
            <div className="grid gap-2"><Label htmlFor="ps">{t.starts}</Label><Input id="ps" name="startsAt" type="date" /></div>
            <div className="grid gap-2"><Label htmlFor="pe">{t.ends}</Label><Input id="pe" name="endsAt" type="date" /></div>
            <div className="grid gap-2"><Label htmlFor="pu">{t.limit}</Label><Input id="pu" name="usageLimit" type="number" min={1} /></div>
            <label className="flex items-center gap-2 text-sm md:col-span-3"><input type="checkbox" name="showOnStorefront" />{t.storefront}</label>
            <div><Button>{t.create}</Button></div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
