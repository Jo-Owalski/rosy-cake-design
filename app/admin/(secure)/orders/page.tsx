import Link from "next/link";
import { readState } from "@/lib/data";
import { formatLocalDate, localDate, addDays } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";
import { ORDER_STATUSES, ORDER_STATUS_LABEL } from "@/lib/domain/orders";
import { orderBalance } from "@/lib/services/payments";
import { Card, Empty, Flash, PageTitle, StatusBadge } from "@/components/admin";
import { manualOrderAction } from "../../actions";

export const metadata = { title: "Orders" };

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase().trim();
  const rows = await readState((s) =>
    s.orders
      .map((o) => ({ o, c: s.contacts.find((c) => c.id === o.contactId)!, b: orderBalance(s, o.id) }))
      .filter(({ o, c }) => (!sp.status || o.status === sp.status) && (!q || [o.number, c.name, c.email ?? "", c.phoneE164 ?? "", o.description].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => a.o.requestedDate.localeCompare(b.o.requestedDate)),
  );
  // Simple 14-day calendar strip
  const today = localDate();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  return (
    <>
      <PageTitle title="Orders" />
      <Flash msg={sp.msg} error={sp.error} />
      <div className="mb-6 overflow-x-auto">
        <ol className="flex gap-2 text-xs" aria-label="Next 14 days">
          {days.map((d) => {
            const n = rows.filter((r) => r.o.requestedDate === d && r.o.status !== "cancelled").length;
            return (
              <li key={d} className={`min-w-[64px] rounded-xl border px-2 py-2 text-center ${n ? "border-rose bg-shell" : "border-line bg-white"}`}>
                <span className="block text-muted">{formatLocalDate(d).split(",")[0]}</span>
                <span className="block font-semibold">{d.slice(8)}</span>
                <span className="block">{n ? `${n} order${n > 1 ? "s" : ""}` : "—"}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <label htmlFor="q" className="sr-only">Search</label>
        <input id="q" name="q" defaultValue={sp.q} placeholder="Search name, phone, order #" className="input max-w-xs" />
        <label htmlFor="status" className="sr-only">Status</label>
        <select id="status" name="status" defaultValue={sp.status ?? ""} className="input max-w-[200px]">
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
        </select>
        <button className="btn btn-ghost !min-h-[44px]">Filter</button>
      </form>
      {rows.length ? (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full text-sm">
            <thead className="bg-ivory text-left text-xs text-muted"><tr><th className="p-3">Order</th><th className="p-3">Date</th><th className="p-3">Customer</th><th className="p-3">Source</th><th className="p-3">Status</th><th className="p-3">Payment</th><th className="p-3 text-right">Balance</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ o, c, b }) => (
                <tr key={o.id} className="hover:bg-ivory">
                  <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.number}</Link><span className="block text-xs text-muted">{o.kind}</span></td>
                  <td className="p-3 whitespace-nowrap">{formatLocalDate(o.requestedDate)}</td>
                  <td className="p-3">{c.name}</td>
                  <td className="p-3 capitalize">{o.source}</td>
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                  <td className="p-3"><StatusBadge status={o.paymentStatus} /></td>
                  <td className="p-3 text-right">{o.totals ? formatCAD(b.outstandingCents) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No orders match.</Empty>}

      <Card title="Enter an order manually (phone, in person)" className="mt-8">
        <form action={manualOrderAction} className="grid gap-3 md:grid-cols-2">
          <div className="field"><label htmlFor="m-name">Customer name</label><input id="m-name" name="name" required className="input" /></div>
          <div className="field"><label htmlFor="m-phone">Phone</label><input id="m-phone" name="phone" className="input" /></div>
          <div className="field"><label htmlFor="m-email">Email</label><input id="m-email" name="email" type="email" className="input" /></div>
          <div className="field"><label htmlFor="m-date">Date</label><input id="m-date" name="requestedDate" type="date" required className="input" /></div>
          <div className="field"><label htmlFor="m-kind">Type</label><select id="m-kind" name="kind" className="input"><option value="custom">Custom cake</option><option value="catering">Catering</option></select></div>
          <div className="field md:col-span-2"><label htmlFor="m-desc">Description</label><textarea id="m-desc" name="description" required className="input !min-h-[80px]" /></div>
          <div><button className="btn btn-primary">Create — then send a quote</button></div>
        </form>
      </Card>
    </>
  );
}
