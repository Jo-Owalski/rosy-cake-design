import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { addDays, formatLocalDate, localDate } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";
import { ORDER_STATUSES, ORDER_STATUS_LABEL } from "@/lib/domain/orders";
import { orderBalance } from "@/lib/services/payments";
import { cn } from "@/lib/utils";
import { manualOrderAction } from "../_actions/orders";

export const metadata = { title: "Orders & quotes" };

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase().trim();
  const { rows, capacity } = await readAdmin((s) => ({
    rows: s.orders
      .map((o) => ({ o, c: s.contacts.find((c) => c.id === o.contactId)!, b: orderBalance(s, o.id) }))
      .filter(({ o, c }) => (!sp.status || o.status === sp.status) && (!q || [o.number, c.name, c.email ?? "", c.phoneE164 ?? "", o.description].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => a.o.requestedDate.localeCompare(b.o.requestedDate)),
    capacity: s.settings.dailyCapacity,
  }));
  const today = localDate();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  return (
    <>
      <PageHeader title="Orders & quotes" description="Website orders, custom requests, WhatsApp and manual orders in one list." />
      <div className="mb-6 overflow-x-auto">
        <ol className="flex gap-2 text-xs" aria-label="Next 14 days">
          {days.map((d) => {
            const n = rows.filter((r) => r.o.requestedDate === d && r.o.status !== "cancelled").length;
            return (
              <li key={d} className={cn("min-w-[68px] border px-2 py-2 text-center", n ? "border-rose bg-shell" : "border-line bg-card")}>
                <span className="block text-muted-foreground">{formatLocalDate(d).split(",")[0]}</span>
                <span className="block font-semibold">{d.slice(8)}</span>
                <span className="block">{n ? `${n}/${capacity}` : "–"}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Label htmlFor="q" className="sr-only">Search</Label>
        <Input id="q" name="q" defaultValue={sp.q} placeholder="Search name, phone, order #" className="max-w-xs bg-card" />
        <Label htmlFor="status" className="sr-only">Status</Label>
        <select id="status" name="status" defaultValue={sp.status ?? ""} className={cn(selectClass, "max-w-[200px]")}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
        </select>
        <Button variant="outline">Filter</Button>
      </form>
      {rows.length ? (
        <div className="border border-line bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Date</TableHead><TableHead>Customer</TableHead><TableHead>Source</TableHead><TableHead>Status</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map(({ o, c, b }) => (
                <TableRow key={o.id}>
                  <TableCell><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link><span className="block text-xs text-muted-foreground">{o.kind}</span></TableCell>
                  <TableCell>{formatLocalDate(o.requestedDate)}</TableCell>
                  <TableCell>{c.name}</TableCell>
                  <TableCell className="capitalize">{o.source}</TableCell>
                  <TableCell><StatusBadge status={o.status} /></TableCell>
                  <TableCell><StatusBadge status={o.paymentStatus} /></TableCell>
                  <TableCell className="text-right">{o.totals ? formatCAD(b.outstandingCents) : "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : <Empty>No orders match.</Empty>}

      <Card className="mt-8">
        <CardHeader><CardTitle>Enter an order manually</CardTitle></CardHeader>
        <CardContent>
          <form action={manualOrderAction} className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="m-name">Customer name</Label><Input id="m-name" name="name" required /></div>
            <div className="grid gap-2"><Label htmlFor="m-phone">Phone</Label><Input id="m-phone" name="phone" /></div>
            <div className="grid gap-2"><Label htmlFor="m-email">Email</Label><Input id="m-email" name="email" type="email" /></div>
            <div className="grid gap-2"><Label htmlFor="m-date">Date</Label><Input id="m-date" name="requestedDate" type="date" required /></div>
            <div className="grid gap-2"><Label htmlFor="m-kind">Type</Label><select id="m-kind" name="kind" className={selectClass}><option value="custom">Custom cake</option><option value="catering">Catering</option></select></div>
            <div className="grid gap-2"><Label htmlFor="m-source">Came in via</Label><select id="m-source" name="source" className={selectClass}><option value="manual">Phone / in person</option><option value="whatsapp">WhatsApp</option></select></div>
            <div className="grid gap-2 md:col-span-2"><Label htmlFor="m-desc">Description</Label><Textarea id="m-desc" name="description" required /></div>
            <div><Button>Create, then send a quote</Button></div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
