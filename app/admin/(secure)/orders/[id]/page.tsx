import Link from "next/link";
import { notFound } from "next/navigation";
import { readState } from "@/lib/data";
import { formatLocalDate } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";
import { nextStatuses, ORDER_STATUSES, ORDER_STATUS_LABEL } from "@/lib/domain/orders";
import { orderBalance } from "@/lib/services/payments";
import { Card, Flash, PageTitle, StatusBadge } from "@/components/admin";
import { invoiceAction, paymentAction, quoteAction, refundAction, transitionAction } from "../../../actions";

export const metadata = { title: "Order" };

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const d = await readState((s) => {
    const order = s.orders.find((o) => o.id === id);
    if (!order) return null;
    return { ...orderBalance(s, id), contact: s.contacts.find((c) => c.id === order.contactId)!, invoices: s.invoices.filter((i) => i.orderId === id), jobs: s.reminderJobs.filter((j) => j.orderId === id), settings: s.settings };
  });
  if (!d) notFound();
  const { order, contact, payments, refunds, paidCents, outstandingCents, dueNowCents, invoices, jobs } = d;
  const next = nextStatuses(order.status);
  const latestQuote = order.quotes.filter((q) => !q.superseded).at(-1);

  return (
    <>
      <PageTitle title={`Order ${order.number}`}>
        <div className="flex gap-2"><StatusBadge status={order.status} /><StatusBadge status={order.paymentStatus} /></div>
      </PageTitle>
      <Flash msg={sp.msg} error={sp.error} />
      {order.needsReconciliation && <p className="mb-4 rounded-xl bg-rose px-4 py-3 text-sm text-white">Payment needs reconciliation (paid after the hold expired, or on a cancelled order). Check capacity and contact the customer.</p>}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="grid gap-6">
          <Card title="Request">
            <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
              <dt className="text-muted">Date</dt><dd>{formatLocalDate(order.requestedDate)} · {order.fulfillment}{order.deliveryAddress ? ` — ${order.deliveryAddress}` : ""}</dd>
              <dt className="text-muted">Type / source</dt><dd className="capitalize">{order.kind} · {order.source}</dd>
              {order.guestCount && (<><dt className="text-muted">Guests</dt><dd>{order.guestCount}</dd></>)}
              {order.dietaryNotes && (<><dt className="text-muted">Dietary</dt><dd className="text-rose-deep">{order.dietaryNotes}</dd></>)}
            </dl>
            {order.items.length > 0 && (
              <ul className="mt-3 text-sm">{order.items.map((i, k) => <li key={k}>{i.quantity} × {i.name} — {i.variantLabel}{i.flavour ? `, ${i.flavour}` : ""}{i.inscription ? ` · “${i.inscription}”` : ""}</li>)}</ul>
            )}
            {order.description && <p className="mt-3 whitespace-pre-line rounded-xl bg-ivory p-3 text-sm">{order.description}</p>}
            {order.media.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {order.media.map((m) => (
                  <a key={m.id} href={`/api/admin/media/${order.id}/${m.id}`} target="_blank" rel="noreferrer" className="block h-20 w-20 overflow-hidden rounded-lg border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/admin/media/${order.id}/${m.id}`} alt="Customer inspiration" className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </Card>

          {["requested", "quoted"].includes(order.status) && (
            <Card title={latestQuote ? `Revise quote (current v${latestQuote.version})` : "Send a quote"}>
              {latestQuote && <p className="mb-3 text-sm text-muted">v{latestQuote.version}: {formatCAD(latestQuote.totals.totalCents)} incl. tax · expires {new Date(latestQuote.expiresAt).toLocaleDateString("en-CA")}{latestQuote.acceptedAt ? " · accepted" : ""}. A revision requires the customer to accept again.</p>}
              <form action={quoteAction.bind(null, order.id)} className="grid gap-3">
                <div className="field"><label htmlFor="lines">Lines — one per row: description | amount</label><textarea id="lines" name="lines" required className="input font-mono text-sm" placeholder={"Three-tier wedding cake, 120 servings | 950\nDelivery & setup | 75"} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="field"><label htmlFor="depositPct">Deposit %</label><input id="depositPct" name="depositPct" type="number" min={0} max={100} placeholder="default" className="input" /></div>
                  <div className="field"><label htmlFor="validDays">Valid (days)</label><input id="validDays" name="validDays" type="number" min={1} max={60} placeholder={String(d.settings.quoteValidityDays)} className="input" /></div>
                </div>
                <div className="field"><label htmlFor="notes">Note to customer</label><input id="notes" name="notes" className="input" /></div>
                <div><button className="btn btn-primary">Save quote</button></div>
              </form>
              <p className="mt-3 text-xs text-muted">Tax ({d.settings.taxLabel}) is added automatically. Sending the quote by email/WhatsApp arrives with the messaging phase; share the customer&apos;s tracking link meanwhile.</p>
            </Card>
          )}

          <Card title="History">
            <ol className="space-y-1.5 text-sm">{[...order.history].reverse().map((h, i) => <li key={i}><span className="text-muted">{new Date(h.at).toLocaleString("en-CA", { timeZone: "America/Edmonton", dateStyle: "medium", timeStyle: "short" })}</span> · {h.event} <span className="text-xs text-muted">({h.actor})</span></li>)}</ol>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card title="Customer">
            <p className="font-medium">{contact.name}</p>
            <p className="text-sm">{contact.phoneE164 ?? "No phone"}</p>
            <p className="text-sm">{contact.email ?? "No email"}</p>
          </Card>

          <Card title="Payments">
            {order.totals ? (
              <>
                <dl className="grid gap-1 text-sm">
                  <div className="flex justify-between"><dt>Total</dt><dd className="font-semibold">{formatCAD(order.totals.totalCents)}</dd></div>
                  <div className="flex justify-between"><dt>Deposit</dt><dd>{formatCAD(order.totals.depositCents)}</dd></div>
                  <div className="flex justify-between"><dt>Paid</dt><dd>{formatCAD(paidCents)}</dd></div>
                  <div className="flex justify-between"><dt>Outstanding</dt><dd className="font-semibold">{formatCAD(outstandingCents)}</dd></div>
                  {order.balanceDueDate && <div className="flex justify-between"><dt>Balance due</dt><dd>{formatLocalDate(order.balanceDueDate)}</dd></div>}
                </dl>
                <ul className="mt-3 divide-y divide-line text-xs">
                  {payments.map((p) => <li key={p.id} className="py-1.5">{formatCAD(p.amountCents)} · {p.method} · {p.reference ?? p.externalId?.slice(0, 18)} · {p.verifiedAt?.slice(0, 10)}</li>)}
                  {refunds.map((r) => <li key={r.id} className="py-1.5 text-rose-deep">Refund −{formatCAD(r.amountCents)} · {r.reason}</li>)}
                </ul>
                {outstandingCents > 0 && (
                  <form action={paymentAction.bind(null, order.id)} className="mt-4 grid gap-2 border-t border-line pt-4">
                    <p className="text-sm font-medium">Record a verified Interac or cash payment</p>
                    <div className="grid grid-cols-2 gap-2">
                      <select name="method" className="input" aria-label="Method"><option value="interac">Interac</option><option value="cash">Cash</option></select>
                      <input name="amount" defaultValue={(dueNowCents / 100).toFixed(2)} className="input" aria-label="Amount (CAD)" />
                    </div>
                    <input name="reference" required placeholder="e-Transfer reference" className="input" aria-label="Reference" />
                    <button className="btn btn-primary">Mark received</button>
                  </form>
                )}
                {payments.length > 0 && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer">Record a refund</summary>
                    <form action={refundAction.bind(null, order.id)} className="mt-2 grid gap-2">
                      <select name="paymentId" className="input" aria-label="Payment">{payments.map((p) => <option key={p.id} value={p.id}>{formatCAD(p.amountCents)} · {p.method}</option>)}</select>
                      <input name="amount" placeholder="Amount" className="input" aria-label="Refund amount" required />
                      <input name="reason" placeholder="Reason" className="input" aria-label="Reason" required />
                      <button className="btn btn-ghost">Record refund</button>
                    </form>
                  </details>
                )}
              </>
            ) : <p className="text-sm text-muted">No price yet — send a quote first.</p>}
          </Card>

          {order.totals && (
            <Card title="Documents">
              <ul className="text-sm">{invoices.map((i) => <li key={i.id}><a className="underline" href={`/api/admin/invoice/${i.id}`} target="_blank" rel="noreferrer">{i.number}</a> <span className="text-xs text-muted">{i.issuedAt.slice(0, 10)}</span></li>)}</ul>
              <div className="mt-3 flex gap-2">
                <form action={invoiceAction.bind(null, order.id)}><input type="hidden" name="kind" value="invoice" /><button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm">Issue invoice</button></form>
                <form action={invoiceAction.bind(null, order.id)}><input type="hidden" name="kind" value="receipt" /><button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm">Issue receipt</button></form>
              </div>
            </Card>
          )}

          <Card title="Status">
            <form action={transitionAction.bind(null, order.id)} className="grid gap-2">
              <select name="to" className="input" aria-label="New status">
                {(next.length ? next : []).map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
                <optgroup label="Override (audited)">{ORDER_STATUSES.filter((s) => !next.includes(s) && s !== order.status).map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}</optgroup>
              </select>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="override" /> Allow override of the usual flow</label>
              <button className="btn btn-ghost">Update status</button>
            </form>
            <p className="mt-2 text-xs text-muted">Cancelling releases the date and stops reminders.</p>
          </Card>

          {jobs.length > 0 && (
            <Card title="Reminders">
              <ul className="text-xs">{jobs.map((j) => <li key={j.id}>{j.kind} · {j.channel} · {j.sendOn} · <StatusBadge status={j.status} /></li>)}</ul>
            </Card>
          )}
          <Link href="/admin/orders" className="text-sm underline">← All orders</Link>
        </div>
      </div>
    </>
  );
}
