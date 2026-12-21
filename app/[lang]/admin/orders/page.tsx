import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { FormDialog } from "@/components/admin/form-dialog";
import { DataTableToolbar } from "@/components/admin/data-table/toolbar";
import { Pagination, SortHeader, TableEmpty } from "@/components/admin/data-table/parts";
import { RowActions, type RowAction } from "@/components/admin/data-table/row-actions";
import { PhoneFields } from "@/components/forms/phone-fields";
import { FormActions, SubmitButton } from "@/components/admin/fields";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";
import { requireAdmin } from "@/lib/auth/admin";
import { pageStoreFor } from "@/lib/db/repos";
import { addDays, localDate } from "@/lib/domain/dates";
import { ORDER_STATUSES } from "@/lib/domain/orders";
import { listOrders, type OrderRow } from "@/lib/services/admin-lists";
import { cn } from "@/lib/utils";
import { manualOrderAction } from "../_actions/orders";
import { fmt, formatDay, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { withLocale, type Locale } from "@/lib/i18n/config";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).orders.title };
}

const PAYMENT_STATUSES = ["unpaid", "partial", "paid", "refunded", "disputed"] as const;
const KEYS = ["q", "status", "payment", "fulfillment", "lang", "from", "to", "contact", "sort"] as const;

function orderActions(r: OrderRow, a: AdminDictionary, locale: Locale): RowAction[] {
  const L = (p: string) => withLocale(locale, p);
  const list: RowAction[] = [
    { kind: "link", label: a.table.open, href: L(`/admin/orders/${r.order.id}`) },
    { kind: "link", label: a.table.customerOrders, href: L(`/admin/orders?contact=${r.order.contactId}`) },
  ];
  if (r.conversationId) list.push({ kind: "link", label: a.table.openConversation, href: L(`/admin/conversations/${r.conversationId}`) });
  if (r.contact?.whatsappE164) list.push({ kind: "separator" }, { kind: "copy", label: a.table.copyWhatsapp, value: r.contact.whatsappE164, done: a.table.copied });
  return list;
}

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const locale = await getLocale();
  const L = (p: string) => withLocale(locale, p);
  const a = await getAdminDictionary(locale);
  const t = a.orders;
  const tb = a.table;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const formatLocalDate = (d: string) => formatDay(d, locale);
  const sp = await searchParams;
  await requireAdmin();
  const { list, booked, capacity, delivery } = (await pageStoreFor({ allOrders: true, contactConversations: true })).read((s) => ({
    list: listOrders(s, sp),
    booked: s.orders.filter((o) => o.status !== "cancelled").map((o) => o.requestedDate),
    capacity: s.settings.dailyCapacity,
    delivery: { enabled: s.settings.deliveryEnabled, feeCents: s.settings.deliveryFeeCents },
  }));
  const today = localDate();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const base = L("/admin/orders");
  const params = Object.fromEntries(KEYS.map((k) => [k, sp[k]]));
  const sortProps = { current: list.sort, base, params, sortLabel: tb.sortBy };
  const filtered = KEYS.some((k) => k !== "sort" && sp[k]);
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <FormDialog trigger={t.manualTitle} title={t.manualTitle} triggerVariant="default" triggerSize="default">
          <ManualOrderForm t={t} a={a} locale={locale} delivery={{ enabled: delivery.enabled, fee: formatCAD(delivery.feeCents) }} />
        </FormDialog>
      </PageHeader>
      <div className="mb-6 overflow-x-auto">
        <ol className="flex gap-2 text-xs" aria-label={t.next14}>
          {days.map((d) => {
            const n = booked.filter((x) => x === d).length;
            return (
              <li key={d}>
                <Link href={`${base}?from=${d}&to=${d}`} className={cn("block min-w-[68px] rounded-md border px-2 py-2 text-center hover:border-rose", n ? "border-rose bg-shell" : "border-line bg-card")}>
                  <span className="block text-muted-foreground">{formatLocalDate(d).split(",")[0]}</span>
                  <span className="block font-semibold">{d.slice(8)}</span>
                  <span className="block">{n ? `${n}/${capacity}` : "–"}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      <DataTableToolbar
        searchLabel={a.common.search}
        searchPlaceholder={t.searchPlaceholder}
        resetLabel={tb.reset}
        filters={[
          { key: "status", label: a.common.status, options: [{ value: "", label: t.allStatuses }, ...ORDER_STATUSES.map((s) => ({ value: s, label: a.status[s] }))] },
          { key: "payment", label: t.payment, options: [{ value: "", label: tb.allPayments }, ...PAYMENT_STATUSES.map((s) => ({ value: s, label: a.status[s] }))] },
          { key: "fulfillment", label: tb.fulfillment, options: [{ value: "", label: tb.allFulfillments }, { value: "pickup", label: a.fulfillment.pickup }, { value: "delivery", label: a.fulfillment.delivery }] },
          { key: "lang", label: tb.language, options: [{ value: "", label: tb.allLanguages }, { value: "en", label: a.languages.en }, { value: "fr", label: a.languages.fr }] },
          { key: "from", label: tb.from, type: "date" },
          { key: "to", label: tb.to, type: "date" },
        ]}
      />
      {list.total === 0 ? (
        <TableEmpty>{filtered ? tb.noResults : t.noMatch}</TableEmpty>
      ) : (
        <>
          <div className="hidden max-h-[70vh] overflow-auto rounded-lg border border-line bg-card md:block">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
                <TableRow>
                  <TableHead><SortHeader label={t.order} sortKey="number" {...sortProps} /></TableHead>
                  <TableHead><SortHeader label={a.common.date} sortKey="date" {...sortProps} /></TableHead>
                  <TableHead>{t.customer}</TableHead>
                  <TableHead>{t.source}</TableHead>
                  <TableHead>{tb.fulfillment}</TableHead>
                  <TableHead>{a.common.status}</TableHead>
                  <TableHead>{t.payment}</TableHead>
                  <TableHead className="text-right"><SortHeader label={t.balance} sortKey="total" {...sortProps} /></TableHead>
                  <TableHead className="w-12"><span className="sr-only">{tb.actions}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((r) => (
                  <TableRow key={r.order.id}>
                    <TableCell><Link href={L(`/admin/orders/${r.order.id}`)} className="font-medium hover:underline">{r.order.number}</Link><span className="block text-xs text-muted-foreground">{a.kinds[r.order.kind]}</span></TableCell>
                    <TableCell className="whitespace-nowrap">{formatLocalDate(r.order.requestedDate)}</TableCell>
                    <TableCell><span className="block">{r.contact?.name ?? "–"}</span><span className="block font-mono text-xs text-muted-foreground">{r.contact?.phoneE164 ?? ""}</span></TableCell>
                    <TableCell className="text-xs">{a.sources[r.order.source]}</TableCell>
                    <TableCell className="text-xs">{a.fulfillment[r.order.fulfillment]} <Badge variant="outline" className="ml-1 border-line uppercase">{r.order.locale ?? "en"}</Badge></TableCell>
                    <TableCell><StatusBadge status={r.order.status} /></TableCell>
                    <TableCell><StatusBadge status={r.order.paymentStatus} /></TableCell>
                    <TableCell className="text-right tabular-nums">{r.order.totals ? formatCAD(r.outstandingCents) : "–"}</TableCell>
                    <TableCell><RowActions label={fmt(tb.actionsFor, { name: r.order.number })} actions={orderActions(r, a, locale)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="grid gap-2 md:hidden">
            {list.rows.map((r) => (
              <li key={r.order.id} className="rounded-lg border border-line bg-card p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={L(`/admin/orders/${r.order.id}`)} className="font-medium hover:underline">{r.order.number}</Link>
                    <p className="truncate text-xs text-muted-foreground">{r.contact?.name ?? "–"} · {formatLocalDate(r.order.requestedDate)}</p>
                  </div>
                  <RowActions label={fmt(tb.actionsFor, { name: r.order.number })} actions={orderActions(r, a, locale)} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={r.order.status} />
                  <StatusBadge status={r.order.paymentStatus} />
                  <span className="ml-auto tabular-nums">{r.order.totals ? formatCAD(r.outstandingCents) : "–"}</span>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={list.page} pages={list.pages} total={list.total} base={base} params={params} labels={{ total: tb.ordersTotal, page: tb.page, previous: tb.previous, next: tb.next }} />
        </>
      )}
    </>
  );
}

function ManualOrderForm({ t, a, locale, delivery }: { t: AdminDictionary["orders"]; a: AdminDictionary; locale: string; delivery: { enabled: boolean; fee: string } }) {
  return (
          <form action={manualOrderAction} className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="m-name">{t.customerName}</Label><Input id="m-name" name="name" required /></div>
            <PhoneFields idPrefix="m-" className="sm:col-span-2" labels={{ phone: a.common.phoneContact, phoneHint: a.common.phoneHint, whatsapp: a.common.whatsapp, whatsappHint: a.common.whatsappHint, same: a.common.whatsappSame, prefix: a.common.phonePrefix }} />
            <div className="grid gap-2"><Label htmlFor="m-email">{a.common.email}</Label><Input id="m-email" name="email" type="email" /></div>
            <div className="grid gap-2"><Label htmlFor="m-date">{a.common.date}</Label><Input id="m-date" name="requestedDate" type="date" required min={localDate()} /></div>
            <div className="grid gap-2"><Label htmlFor="m-kind">{a.common.type}</Label><select id="m-kind" name="kind" className={selectClass}><option value="custom">{t.customCake}</option><option value="catering">{t.catering}</option></select></div>
            <div className="grid gap-2"><Label htmlFor="m-source">{t.cameVia}</Label><select id="m-source" name="source" className={selectClass}><option value="manual">{t.phoneInPerson}</option><option value="whatsapp">{t.whatsapp}</option></select></div>
            <div className="grid gap-2"><Label htmlFor="m-locale">{t.language}</Label><select id="m-locale" name="locale" defaultValue={locale} className={selectClass}><option value="en">English</option><option value="fr">Français</option></select></div>
            <div className="grid gap-2">
              <Label htmlFor="m-ful">{t.fulfillmentLabel}</Label>
              <select id="m-ful" name="fulfillment" className={selectClass} aria-describedby="m-ful-hint">
                <option value="pickup">{a.fulfillment.pickup}</option>
                <option value="delivery" disabled={!delivery.enabled}>{a.fulfillment.delivery}</option>
              </select>
              <p id="m-ful-hint" className="text-xs text-muted-foreground">{delivery.enabled ? fmt(t.deliveryFeeHint, { fee: delivery.fee }) : t.deliveryOff}</p>
            </div>
            <div className="grid gap-2"><Label htmlFor="m-addr">{t.deliveryAddress}</Label><Input id="m-addr" name="deliveryAddress" maxLength={200} autoComplete="street-address" /></div>
            <div className="grid gap-2 sm:col-span-2"><Label htmlFor="m-desc">{a.common.description}</Label><Textarea id="m-desc" name="description" required /></div>
            <FormActions><SubmitButton>{t.create}</SubmitButton></FormActions>
          </form>
  );
}
