import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { MockNote, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { formatLocalDate } from "@/lib/domain/dates";
import { formatCAD } from "@/lib/domain/money";
import { nextStatuses, ORDER_STATUSES, ORDER_STATUS_LABEL } from "@/lib/domain/orders";
import { orderBalance } from "@/lib/services/payments";
import { documentAction, paymentAction, quoteAction, refundAction, transitionAction } from "../../_actions/orders";

export const metadata = { title: "Order" };
const DOC_LABEL = { quote: "Quotation", invoice: "Invoice", receipt: "Receipt", final_invoice: "Final paid invoice" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-CA", { timeZone: "America/Edmonton", dateStyle: "medium", timeStyle: "short" });

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await readAdmin((s) => {
    const order = s.orders.find((o) => o.id === id);
    if (!order) return null;
    return {
      ...orderBalance(s, id),
      contact: s.contacts.find((c) => c.id === order.contactId)!,
      conversation: s.conversations.find((c) => c.contactId === order.contactId) ?? null,
      invoices: s.invoices.filter((i) => i.orderId === id),
      jobs: s.reminderJobs.filter((j) => j.orderId === id),
      settings: s.settings,
    };
  });
  if (!d) notFound();
  const { order, contact, payments, refunds, paidCents, outstandingCents, dueNowCents, invoices, jobs, settings, conversation } = d;
  const next = nextStatuses(order.status);
  const latestQuote = order.quotes.filter((q) => !q.superseded).at(-1);
  const transition = transitionAction.bind(null, order.id);
  const docAction = documentAction.bind(null, order.id);

  return (
    <>
      <PageHeader title={`Order ${order.number}`}>
        <div className="flex gap-2"><StatusBadge status={order.status} /><StatusBadge status={order.paymentStatus} /></div>
      </PageHeader>
      {order.needsReconciliation && <p className="mb-4 bg-berry px-4 py-3 text-sm text-ivory">Payment needs reconciliation (paid after the hold expired, or on a cancelled order). Check capacity and contact the customer.</p>}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="grid min-w-0 content-start gap-6">
          <Card>
            <CardHeader><CardTitle>Request</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">Date</dt><dd>{formatLocalDate(order.requestedDate)} · {order.fulfillment}{order.deliveryAddress ? `, ${order.deliveryAddress}` : ""}</dd>
                <dt className="text-muted-foreground">Type / source</dt><dd className="capitalize">{order.kind} · {order.source}</dd>
                {order.guestCount && (<><dt className="text-muted-foreground">Guests</dt><dd>{order.guestCount}</dd></>)}
                {order.dietaryNotes && (<><dt className="text-muted-foreground">Dietary</dt><dd className="text-rose-deep">{order.dietaryNotes}</dd></>)}
              </dl>
              {order.items.length > 0 && <ul className="mt-3 text-sm">{order.items.map((i, k) => <li key={k}>{i.quantity} × {i.name}, {i.variantLabel}{i.flavour ? `, ${i.flavour}` : ""}{i.inscription ? ` · “${i.inscription}”` : ""}</li>)}</ul>}
              {order.description && <p className="mt-3 whitespace-pre-line bg-ivory p-3 text-sm">{order.description}</p>}
              {order.media.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {order.media.map((m) => (
                    <a key={m.id} href={`/api/admin/media/${order.id}/${m.id}`} target="_blank" rel="noreferrer" className="block size-20 overflow-hidden border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/admin/media/${order.id}/${m.id}`} alt={`Reference photo from ${m.source}`} className="size-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {["requested", "quoted"].includes(order.status) && (
            <Card>
              <CardHeader><CardTitle>{latestQuote ? `Revise quote (current v${latestQuote.version})` : "Prepare a quote"}</CardTitle></CardHeader>
              <CardContent>
                {latestQuote && <p className="mb-3 text-sm text-muted-foreground">v{latestQuote.version}: {formatCAD(latestQuote.totals.totalCents)} incl. tax · expires {new Date(latestQuote.expiresAt).toLocaleDateString("en-CA")}{latestQuote.acceptedAt ? " · accepted" : ""}. A revision must be accepted again.</p>}
                <form action={quoteAction.bind(null, order.id)} className="grid gap-3">
                  <div className="grid gap-2"><Label htmlFor="lines">Lines, one per row: description | amount</Label><Textarea id="lines" name="lines" required className="font-mono text-sm" placeholder={"Three-tier wedding cake, 120 servings | 950\nDelivery & setup | 75"} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-2"><Label htmlFor="depositPct">Deposit %</Label><Input id="depositPct" name="depositPct" type="number" min={0} max={100} placeholder="default" /></div>
                    <div className="grid gap-2"><Label htmlFor="validDays">Valid (days)</Label><Input id="validDays" name="validDays" type="number" min={1} max={60} placeholder={String(settings.quoteValidityDays)} /></div>
                  </div>
                  <div className="grid gap-2"><Label htmlFor="notes">Note to customer</Label><Input id="notes" name="notes" /></div>
                  <div><Button>Save quote</Button></div>
                </form>
                <p className="mt-3 text-xs text-muted-foreground">{settings.taxLabel} is added automatically from Settings. Then issue the quotation PDF under Documents and share it from the conversation or tracking link.</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-1.5 text-sm">{[...order.history].reverse().map((h, i) => <li key={i}><span className="text-muted-foreground">{when(h.at)}</span> · {h.event} <span className="text-xs text-muted-foreground">({h.actor})</span></li>)}</ol>
            </CardContent>
          </Card>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Card>
            <CardHeader><CardTitle>Customer</CardTitle></CardHeader>
            <CardContent className="text-sm">
              <p className="font-medium">{contact.name}</p>
              <p>{contact.phoneE164 ?? "No phone"}</p>
              <p>{contact.email ?? "No email"}</p>
              {conversation && <Link className="mt-2 inline-block underline" href={`/admin/conversations/${conversation.id}`}>Open WhatsApp conversation</Link>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
            <CardContent>
              {order.totals ? (
                <>
                  <dl className="grid gap-1 text-sm">
                    <div className="flex justify-between"><dt>Total</dt><dd className="font-semibold">{formatCAD(order.totals.totalCents)}</dd></div>
                    <div className="flex justify-between"><dt>Deposit</dt><dd>{formatCAD(order.totals.depositCents)}</dd></div>
                    <div className="flex justify-between"><dt>Paid (net)</dt><dd>{formatCAD(paidCents)}</dd></div>
                    <div className="flex justify-between"><dt>Outstanding</dt><dd className="font-semibold">{formatCAD(outstandingCents)}</dd></div>
                    {order.depositDueAt && order.status === "awaiting_deposit" && <div className="flex justify-between"><dt>Deposit due</dt><dd>{when(order.depositDueAt)}</dd></div>}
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
                        <select name="method" className={selectClass} aria-label="Method"><option value="interac">Interac</option><option value="cash">Cash</option></select>
                        <Input name="amount" defaultValue={(dueNowCents / 100).toFixed(2)} aria-label="Amount (CAD)" />
                      </div>
                      <Input name="reference" required placeholder="e-Transfer reference or 'cash'" aria-label="Reference" />
                      <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="verified" required className="mt-0.5" />I have seen these funds in the bank account / in hand. (A customer saying they paid is not enough.)</label>
                      <Button size="sm">Record payment</Button>
                      <p className="text-xs text-muted-foreground">Partial amounts are fine: the balance and reminders update automatically.</p>
                    </form>
                  )}
                  {payments.length > 0 && (
                    <div className="mt-3">
                      <ConfirmForm action={refundAction.bind(null, order.id)} trigger="Record a refund" title="Record a refund" description="This records the refund in the ledger and recalculates the balance. It does not move money: refund through Stripe or Interac yourself." confirmLabel="Record refund" destructive>
                        <select name="paymentId" className={selectClass} aria-label="Payment">{payments.map((p) => <option key={p.id} value={p.id}>{formatCAD(p.amountCents)} · {p.method}</option>)}</select>
                        <Input name="amount" placeholder="Amount" aria-label="Refund amount" required />
                        <Input name="reason" placeholder="Reason" aria-label="Reason" required />
                      </ConfirmForm>
                    </div>
                  )}
                </>
              ) : <p className="text-sm text-muted-foreground">No price yet. Prepare a quote first.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Documents (PDF)</CardTitle></CardHeader>
            <CardContent>
              {invoices.length > 0 && (
                <ul className="mb-3 text-sm">{invoices.map((i) => <li key={i.id}><a className="underline" href={`/api/admin/invoice/${i.id}`} target="_blank" rel="noreferrer">{DOC_LABEL[i.kind]} {i.number}</a> <span className="text-xs text-muted-foreground">{i.issuedAt.slice(0, 10)}</span></li>)}</ul>
              )}
              <div className="flex flex-wrap gap-2">
                {latestQuote && <form action={docAction}><input type="hidden" name="kind" value="quote" /><Button size="sm" variant="outline">Issue quotation</Button></form>}
                {order.totals && <form action={docAction}><input type="hidden" name="kind" value="invoice" /><Button size="sm" variant="outline">Issue invoice</Button></form>}
                {order.totals && outstandingCents === 0 && paidCents > 0 && <form action={docAction}><input type="hidden" name="kind" value="final_invoice" /><Button size="sm" variant="outline">Issue final paid invoice</Button></form>}
              </div>
              {payments.length > 0 && (
                <form action={docAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="kind" value="receipt" />
                  <select name="paymentId" className={selectClass} aria-label="Payment for receipt">{payments.map((p) => <option key={p.id} value={p.id}>{formatCAD(p.amountCents)} · {p.method} · {p.verifiedAt?.slice(0, 10)}</option>)}</select>
                  <Button size="sm" variant="outline">Receipt</Button>
                </form>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Issued documents are numbered once and frozen; re-issuing creates a new number.</p>
              {!settings.taxValidated && <div className="mt-3"><MockNote>Tax settings are not yet confirmed with an accountant. PDFs carry a tax-review note until you confirm them in Settings.</MockNote></div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Status</CardTitle></CardHeader>
            <CardContent>
              <form action={transition} className="grid gap-2">
                <select name="to" className={selectClass} aria-label="New status">
                  {next.filter((s) => s !== "cancelled").map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
                  <optgroup label="Override (audited)">{ORDER_STATUSES.filter((s) => !next.includes(s) && s !== order.status && s !== "cancelled").map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}</optgroup>
                </select>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="override" /> Allow override of the usual flow</label>
                <Button size="sm" variant="outline">Update status</Button>
              </form>
              {order.status !== "cancelled" && (
                <div className="mt-3">
                  <ConfirmForm action={transition} trigger="Cancel order" triggerVariant="ghost" title={`Cancel ${order.number}?`} description="This releases the date and stops reminders. Payments already received stay recorded; refund separately if needed." confirmLabel="Cancel order" destructive>
                    <input type="hidden" name="to" value="cancelled" />
                    <input type="hidden" name="override" value="on" />
                  </ConfirmForm>
                </div>
              )}
            </CardContent>
          </Card>

          {jobs.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Reminders</CardTitle></CardHeader>
              <CardContent><ul className="space-y-1 text-xs">{jobs.map((j) => <li key={j.id}>{j.kind} · {j.channel} · {j.sendOn} · <StatusBadge status={j.status} /></li>)}</ul></CardContent>
            </Card>
          )}
          <Link href="/admin/orders" className="text-sm underline">← All orders</Link>
        </div>
      </div>
    </>
  );
}
