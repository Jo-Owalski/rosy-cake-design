import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { FormDialog } from "@/components/admin/form-dialog";
import { translateHistoryEvent } from "@/lib/i18n/history";
import { FormActions, MoneyInput, PercentInput, SubmitButton } from "@/components/admin/fields";
import { MockNote, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { pageStoreFor } from "@/lib/db/repos";
import { nextStatuses, ORDER_STATUSES } from "@/lib/domain/orders";
import { orderBalance } from "@/lib/services/payments";
import { documentAction, paymentAction, quoteAction, refundAction, transitionAction } from "../../_actions/orders";
import { localeHref } from "@/lib/i18n/server";
import { localeTag } from "@/lib/i18n/config";
import { fmt, formatDay, formatInstantDate, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).order.meta };
}

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const L = await localeHref();
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.order;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const formatLocalDate = (d: string) => formatDay(d, locale);
  const when = (iso: string) => new Date(iso).toLocaleString(localeTag[locale], { timeZone: "America/Edmonton", dateStyle: "medium", timeStyle: "short" });
  const { id } = await params;
  await requireAdmin();
  const d = (await pageStoreFor({ orderIds: [id], contactConversations: true })).read((s) => {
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
      <PageHeader title={fmt(t.title, { number: order.number })}>
        <div className="flex gap-2"><StatusBadge status={order.status} /><StatusBadge status={order.paymentStatus} /></div>
      </PageHeader>
      {order.needsReconciliation && <p className="mb-4 bg-berry px-4 py-3 text-sm text-ivory">{t.reconcile}</p>}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="grid min-w-0 content-start gap-6">
          <Card>
            <CardHeader><CardTitle>{t.request}</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">{a.common.date}</dt><dd>{formatLocalDate(order.requestedDate)} · {a.fulfillment[order.fulfillment]}{order.deliveryAddress ? `, ${order.deliveryAddress}` : ""}</dd>
                <dt className="text-muted-foreground">{t.typeSource}</dt><dd>{a.kinds[order.kind]} · {a.sources[order.source]}</dd>
                <dt className="text-muted-foreground">{t.language}</dt><dd>{a.languages[order.locale ?? "en"]}</dd>
                {order.guestCount && (<><dt className="text-muted-foreground">{t.guests}</dt><dd>{order.guestCount}</dd></>)}
                {order.dietaryNotes && (<><dt className="text-muted-foreground">{t.dietary}</dt><dd className="text-rose-deep">{order.dietaryNotes}</dd></>)}
              </dl>
              {order.items.length > 0 && <ul className="mt-3 text-sm">{order.items.map((i, k) => <li key={k}>{i.quantity} × {i.name}, {i.variantLabel}{i.flavour ? `, ${i.flavour}` : ""}{i.inscription ? ` · “${i.inscription}”` : ""}</li>)}</ul>}
              {order.description && <p className="mt-3 whitespace-pre-line bg-ivory p-3 text-sm">{order.description}</p>}
              {order.media.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {order.media.map((m) => (
                    <a key={m.id} href={`/api/admin/media/${order.id}/${m.id}`} target="_blank" rel="noreferrer" className="block size-20 overflow-hidden border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/admin/media/${order.id}/${m.id}`} alt={fmt(t.refPhoto, { source: m.source })} className="size-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {["requested", "quoted"].includes(order.status) && (
            <Card>
              <CardHeader><CardTitle>{latestQuote ? fmt(t.reviseQuote, { version: latestQuote.version }) : t.prepareQuote}</CardTitle></CardHeader>
              <CardContent>
                {latestQuote && <p className="mb-3 text-sm text-muted-foreground">{fmt(t.quoteSummary, { version: latestQuote.version, total: formatCAD(latestQuote.totals.totalCents), date: formatInstantDate(latestQuote.expiresAt, locale) })}{latestQuote.acceptedAt ? t.accepted : ""}{t.revisionNote}</p>}
                <FormDialog trigger={latestQuote ? fmt(t.reviseQuote, { version: latestQuote.version }) : t.prepareQuote} title={latestQuote ? fmt(t.reviseQuote, { version: latestQuote.version }) : t.prepareQuote} description={fmt(t.quoteTaxNote, { tax: settings.taxLabel })} triggerVariant="default">
                  <form action={quoteAction.bind(null, order.id)} className="grid gap-3">
                    <div className="grid gap-2"><Label htmlFor="lines">{t.linesLabel}</Label><Textarea id="lines" name="lines" required className="font-mono text-sm" placeholder={t.linesPlaceholder} defaultValue={!latestQuote && order.fulfillment === "delivery" && settings.deliveryEnabled ? `${t.deliveryLine} | ${(settings.deliveryFeeCents / 100).toFixed(2)}\n` : undefined} aria-describedby={order.fulfillment === "delivery" ? "lines-delivery" : undefined} />{order.fulfillment === "delivery" && <p id="lines-delivery" className="text-xs text-muted-foreground">{fmt(t.deliveryLineHint, { fee: formatCAD(settings.deliveryFeeCents) })}</p>}</div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="grid gap-2"><Label htmlFor="depositPct">{t.depositPct}</Label><PercentInput id="depositPct" name="depositPct" placeholder={t.defaultPlaceholder} /></div>
                      <div className="grid gap-2"><Label htmlFor="validDays">{t.validDays}</Label><Input id="validDays" name="validDays" type="number" min={1} max={60} placeholder={String(settings.quoteValidityDays)} /></div>
                    </div>
                    <div className="grid gap-2"><Label htmlFor="notes">{t.noteToCustomer}</Label><Input id="notes" name="notes" /></div>
                    <FormActions><SubmitButton>{t.saveQuote}</SubmitButton></FormActions>
                  </form>
                </FormDialog>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>{t.history}</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-1.5 text-sm">{[...order.history].reverse().map((h, i) => <li key={i}><span className="text-muted-foreground">{when(h.at)}</span> · {translateHistoryEvent(h.event, locale, { status: a.status, methods: t.methods })} <span className="text-xs text-muted-foreground">({h.actor})</span></li>)}</ol>
            </CardContent>
          </Card>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Card>
            <CardHeader><CardTitle>{t.customer}</CardTitle></CardHeader>
            <CardContent className="text-sm">
              <p className="font-medium">{contact.name}</p>
              <p>{contact.phoneE164 ?? t.noPhone}</p>
              <p className="text-muted-foreground">WhatsApp · {contact.whatsappE164 ?? "–"}</p>
              <p>{contact.email ?? t.noEmail}</p>
              {conversation && <Link className="mt-2 inline-block underline" href={L(`/admin/conversations/${conversation.id}`)}>{t.openConversation}</Link>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t.payments}</CardTitle></CardHeader>
            <CardContent>
              {order.totals ? (
                <>
                  <dl className="grid gap-1 text-sm">
                    <div className="flex justify-between"><dt>{t.total}</dt><dd className="font-semibold">{formatCAD(order.totals.totalCents)}</dd></div>
                    <div className="flex justify-between"><dt>{t.deposit}</dt><dd>{formatCAD(order.totals.depositCents)}</dd></div>
                    <div className="flex justify-between"><dt>{t.paidNet}</dt><dd>{formatCAD(paidCents)}</dd></div>
                    <div className="flex justify-between"><dt>{t.outstanding}</dt><dd className="font-semibold">{formatCAD(outstandingCents)}</dd></div>
                    {order.depositDueAt && order.status === "awaiting_deposit" && <div className="flex justify-between"><dt>{t.depositDue}</dt><dd>{when(order.depositDueAt)}</dd></div>}
                    {order.balanceDueDate && <div className="flex justify-between"><dt>{t.balanceDue}</dt><dd>{formatLocalDate(order.balanceDueDate)}</dd></div>}
                  </dl>
                  <ul className="mt-3 divide-y divide-line text-xs">
                    {payments.map((p) => <li key={p.id} className="py-1.5">{formatCAD(p.amountCents)} · {t.methods[p.method]} · {p.reference ?? p.externalId?.slice(0, 18)} · {p.verifiedAt?.slice(0, 10)}</li>)}
                    {refunds.map((r) => <li key={r.id} className="py-1.5 text-rose-deep">{fmt(t.refundLine, { amount: formatCAD(r.amountCents), reason: r.reason })}</li>)}
                  </ul>
                  {outstandingCents > 0 && (
                    <div className="mt-4 border-t border-line pt-4">
                    <FormDialog trigger={t.recordPayment} title={t.recordTitle} description={t.partialNote} triggerVariant="default">
                    <form action={paymentAction.bind(null, order.id)} className="grid gap-3">
                      <div className="grid grid-cols-2 gap-2">
                        <select name="method" className={selectClass} aria-label={t.method}><option value="interac">{t.interac}</option><option value="cash">{t.cash}</option></select>
                        <MoneyInput name="amount" required defaultValue={(dueNowCents / 100).toFixed(2)} aria-label={t.amountCad} />
                      </div>
                      <Input name="reference" required placeholder={t.referencePlaceholder} aria-label={t.reference} />
                      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="verified" required className="mt-0.5 size-4 accent-[var(--rose)]" />{t.verified}</label>
                      <FormActions><SubmitButton>{t.recordPayment}</SubmitButton></FormActions>
                    </form>
                    </FormDialog>
                    </div>
                  )}
                  {payments.length > 0 && (
                    <div className="mt-3">
                      <ConfirmForm action={refundAction.bind(null, order.id)} trigger={t.refundTrigger} title={t.refundTrigger} description={t.refundDescription} confirmLabel={t.refundConfirm} cancelLabel={a.common.cancel} destructive>
                        <select name="paymentId" className={selectClass} aria-label={t.payment}>{payments.map((p) => <option key={p.id} value={p.id}>{formatCAD(p.amountCents)} · {t.methods[p.method]}</option>)}</select>
                        <MoneyInput name="amount" placeholder={t.amount} aria-label={t.refundAmount} required />
                        <Input name="reason" placeholder={t.reason} aria-label={t.reason} required />
                      </ConfirmForm>
                    </div>
                  )}
                </>
              ) : <p className="text-sm text-muted-foreground">{t.noPrice}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t.documents}</CardTitle></CardHeader>
            <CardContent>
              {invoices.length > 0 && (
                <ul className="mb-3 text-sm">{invoices.map((i) => <li key={i.id}><a className="underline" href={`/api/admin/invoice/${i.id}`} target="_blank" rel="noreferrer">{a.docs[i.kind]} {i.number}</a> <span className="text-xs text-muted-foreground">{i.issuedAt.slice(0, 10)}</span></li>)}</ul>
              )}
              <div className="flex flex-wrap gap-2">
                {latestQuote && <form action={docAction}><input type="hidden" name="kind" value="quote" /><SubmitButton size="sm" variant="outline">{t.issueQuote}</SubmitButton></form>}
                {order.totals && <form action={docAction}><input type="hidden" name="kind" value="invoice" /><SubmitButton size="sm" variant="outline">{t.issueInvoice}</SubmitButton></form>}
                {order.totals && outstandingCents === 0 && paidCents > 0 && <form action={docAction}><input type="hidden" name="kind" value="final_invoice" /><SubmitButton size="sm" variant="outline">{t.issueFinal}</SubmitButton></form>}
              </div>
              {payments.length > 0 && (
                <form action={docAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="kind" value="receipt" />
                  <select name="paymentId" className={selectClass} aria-label={t.receiptFor}>{payments.map((p) => <option key={p.id} value={p.id}>{formatCAD(p.amountCents)} · {t.methods[p.method]} · {p.verifiedAt?.slice(0, 10)}</option>)}</select>
                  <SubmitButton size="sm" variant="outline">{t.receipt}</SubmitButton>
                </form>
              )}
              <p className="mt-3 text-xs text-muted-foreground">{fmt(t.frozenNote, { language: a.languages[order.locale ?? "en"] })}</p>
              {!settings.taxValidated && <div className="mt-3"><MockNote>{t.taxReview}</MockNote></div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t.status}</CardTitle></CardHeader>
            <CardContent>
              <form action={transition} className="grid gap-2">
                <select name="to" className={selectClass} aria-label={t.newStatus}>
                  {next.filter((s) => s !== "cancelled").map((s) => <option key={s} value={s}>{a.status[s]}</option>)}
                  <optgroup label={t.override}>{ORDER_STATUSES.filter((s) => !next.includes(s) && s !== order.status && s !== "cancelled").map((s) => <option key={s} value={s}>{a.status[s]}</option>)}</optgroup>
                </select>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="override" /> {t.allowOverride}</label>
                <SubmitButton size="sm" variant="outline">{t.updateStatus}</SubmitButton>
              </form>
              {order.status !== "cancelled" && (
                <div className="mt-3">
                  <ConfirmForm action={transition} trigger={t.cancelOrder} triggerVariant="ghost" title={fmt(t.cancelTitle, { number: order.number })} description={t.cancelDescription} confirmLabel={t.cancelOrder} cancelLabel={a.common.cancel} destructive>
                    <input type="hidden" name="to" value="cancelled" />
                    <input type="hidden" name="override" value="on" />
                  </ConfirmForm>
                </div>
              )}
            </CardContent>
          </Card>

          {jobs.length > 0 && (
            <Card>
              <CardHeader><CardTitle>{t.reminders}</CardTitle></CardHeader>
              <CardContent><ul className="space-y-1 text-xs">{jobs.map((j) => <li key={j.id}>{t.reminderKinds[j.kind]} · {t.channels[j.channel]} · {formatLocalDate(j.sendOn)} · <StatusBadge status={j.status} /></li>)}</ul></CardContent>
            </Card>
          )}
          <Link href={L("/admin/orders")} className="text-sm underline">{t.allOrders}</Link>
        </div>
      </div>
    </>
  );
}
