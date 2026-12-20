import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { FormDialog } from "@/components/admin/form-dialog";
import { PhoneFields } from "@/components/forms/phone-fields";
import { FormActions, SubmitButton } from "@/components/admin/fields";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";
import { readAdmin } from "@/lib/admin/run";
import { addDays, localDate } from "@/lib/domain/dates";
import { ORDER_STATUSES } from "@/lib/domain/orders";
import { orderBalance } from "@/lib/services/payments";
import { cn } from "@/lib/utils";
import { manualOrderAction } from "../_actions/orders";
import { localeHref } from "@/lib/i18n/server";
import { formatDay, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).orders.title };
}

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const L = await localeHref();
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.orders;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const formatLocalDate = (d: string) => formatDay(d, locale);
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase().trim();
  const { rows, capacity } = await readAdmin((s) => ({
    rows: s.orders
      .map((o) => ({ o, c: s.contacts.find((c) => c.id === o.contactId)!, b: orderBalance(s, o.id) }))
      .filter(({ o, c }) => (!sp.status || o.status === sp.status) && (!sp.contact || o.contactId === sp.contact) && (!q || [o.number, c.name, c.email ?? "", c.phoneE164 ?? "", o.description].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => a.o.requestedDate.localeCompare(b.o.requestedDate)),
    capacity: s.settings.dailyCapacity,
  }));
  const today = localDate();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <FormDialog trigger={t.manualTitle} title={t.manualTitle} triggerVariant="default" triggerSize="default">
          <ManualOrderForm t={t} a={a} locale={locale} />
        </FormDialog>
      </PageHeader>
      <div className="mb-6 overflow-x-auto">
        <ol className="flex gap-2 text-xs" aria-label={t.next14}>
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
        <Label htmlFor="q" className="sr-only">{a.common.search}</Label>
        <Input id="q" name="q" defaultValue={sp.q} placeholder={t.searchPlaceholder} className="max-w-xs bg-card" />
        <Label htmlFor="status" className="sr-only">{a.common.status}</Label>
        <select id="status" name="status" defaultValue={sp.status ?? ""} className={cn(selectClass, "max-w-[200px]")}>
          <option value="">{t.allStatuses}</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{a.status[s]}</option>)}
        </select>
        <Button variant="outline">{a.common.filter}</Button>
      </form>
      {rows.length ? (
        <div className="border border-line bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>{t.order}</TableHead><TableHead>{a.common.date}</TableHead><TableHead>{t.customer}</TableHead><TableHead>{t.source}</TableHead><TableHead>{a.common.status}</TableHead><TableHead>{t.payment}</TableHead><TableHead className="text-right">{t.balance}</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map(({ o, c, b }) => (
                <TableRow key={o.id}>
                  <TableCell><Link href={L(`/admin/orders/${o.id}`)} className="font-medium hover:underline">{o.number}</Link><span className="block text-xs text-muted-foreground">{a.kinds[o.kind]}</span></TableCell>
                  <TableCell>{formatLocalDate(o.requestedDate)}</TableCell>
                  <TableCell>{c.name}</TableCell>
                  <TableCell>{a.sources[o.source]}</TableCell>
                  <TableCell><StatusBadge status={o.status} /></TableCell>
                  <TableCell><StatusBadge status={o.paymentStatus} /></TableCell>
                  <TableCell className="text-right">{o.totals ? formatCAD(b.outstandingCents) : "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : <Empty>{t.noMatch}</Empty>}
    </>
  );
}

function ManualOrderForm({ t, a, locale }: { t: AdminDictionary["orders"]; a: AdminDictionary; locale: string }) {
  return (
          <form action={manualOrderAction} className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="m-name">{t.customerName}</Label><Input id="m-name" name="name" required /></div>
            <PhoneFields idPrefix="m-" className="sm:col-span-2" labels={{ phone: a.common.phoneContact, phoneHint: a.common.phoneHint, whatsapp: a.common.whatsapp, whatsappHint: a.common.whatsappHint, same: a.common.whatsappSame }} />
            <div className="grid gap-2"><Label htmlFor="m-email">{a.common.email}</Label><Input id="m-email" name="email" type="email" /></div>
            <div className="grid gap-2"><Label htmlFor="m-date">{a.common.date}</Label><Input id="m-date" name="requestedDate" type="date" required min={localDate()} /></div>
            <div className="grid gap-2"><Label htmlFor="m-kind">{a.common.type}</Label><select id="m-kind" name="kind" className={selectClass}><option value="custom">{t.customCake}</option><option value="catering">{t.catering}</option></select></div>
            <div className="grid gap-2"><Label htmlFor="m-source">{t.cameVia}</Label><select id="m-source" name="source" className={selectClass}><option value="manual">{t.phoneInPerson}</option><option value="whatsapp">{t.whatsapp}</option></select></div>
            <div className="grid gap-2"><Label htmlFor="m-locale">{t.language}</Label><select id="m-locale" name="locale" defaultValue={locale} className={selectClass}><option value="en">English</option><option value="fr">Français</option></select></div>
            <div className="grid gap-2 sm:col-span-2"><Label htmlFor="m-desc">{a.common.description}</Label><Textarea id="m-desc" name="description" required /></div>
            <FormActions><SubmitButton>{t.create}</SubmitButton></FormActions>
          </form>
  );
}
