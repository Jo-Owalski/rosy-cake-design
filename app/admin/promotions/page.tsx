import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { formatCAD } from "@/lib/domain/money";
import { createPromotionAction, promotionToggleAction } from "../_actions/customers";

export const metadata = { title: "Promotions" };

export default async function Promotions() {
  const promos = await readAdmin((s) => s.promotions);
  return (
    <>
      <PageHeader title="Promotions" description="Codes are checked and redeemed on the server at checkout; usage limits are enforced atomically." />
      <div className="border border-line bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Code</TableHead><TableHead>Discount</TableHead><TableHead>Minimum</TableHead><TableHead>Used</TableHead><TableHead>Dates</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {promos.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.name}</TableCell>
                <TableCell className="font-mono text-xs">{p.code ?? "automatic"}</TableCell>
                <TableCell>{p.kind === "percent" ? `${p.value / 100}%` : formatCAD(p.value)}</TableCell>
                <TableCell>{formatCAD(p.minSpendCents)}</TableCell>
                <TableCell>{p.usageCount}{p.usageLimit ? ` / ${p.usageLimit}` : ""}</TableCell>
                <TableCell className="text-xs">{p.startsAt?.slice(0, 10) ?? "–"} → {p.endsAt?.slice(0, 10) ?? "–"}</TableCell>
                <TableCell><StatusBadge status={p.active ? "active" : "paused"} /></TableCell>
                <TableCell><form action={promotionToggleAction.bind(null, p.id)}><Button size="sm" variant="ghost">{p.active ? "Pause" : "Activate"}</Button></form></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Card className="mt-8">
        <CardHeader><CardTitle>New promotion</CardTitle></CardHeader>
        <CardContent>
          <form action={createPromotionAction} className="grid gap-4 md:grid-cols-4">
            <div className="grid gap-2 md:col-span-2"><Label htmlFor="pn">Name</Label><Input id="pn" name="name" required /></div>
            <div className="grid gap-2"><Label htmlFor="pc">Code</Label><Input id="pc" name="code" placeholder="SPRING10" /></div>
            <div className="grid gap-2"><Label htmlFor="pk">Type</Label><select id="pk" name="kind" className={selectClass}><option value="percent">Percent</option><option value="fixed">Fixed amount</option></select></div>
            <div className="grid gap-2"><Label htmlFor="pv">Value (% or $)</Label><Input id="pv" name="value" required /></div>
            <div className="grid gap-2"><Label htmlFor="pm">Minimum spend ($)</Label><Input id="pm" name="minSpend" defaultValue="0" /></div>
            <div className="grid gap-2"><Label htmlFor="ps">Starts</Label><Input id="ps" name="startsAt" type="date" /></div>
            <div className="grid gap-2"><Label htmlFor="pe">Ends</Label><Input id="pe" name="endsAt" type="date" /></div>
            <div className="grid gap-2"><Label htmlFor="pu">Usage limit</Label><Input id="pu" name="usageLimit" type="number" min={1} /></div>
            <label className="flex items-center gap-2 text-sm md:col-span-3"><input type="checkbox" name="showOnStorefront" />Mention on the storefront</label>
            <div><Button>Create</Button></div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
