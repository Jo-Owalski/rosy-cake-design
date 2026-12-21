import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pageStoreFor } from "@/lib/db/repos";
import { hashToken } from "@/lib/domain/tokens";
import { findOrderByTokenHash } from "@/lib/services/orders";
import { orderBalance } from "@/lib/services/payments";
import type { OrderStatus } from "@/lib/domain/orders";
import { withLocale } from "@/lib/i18n/config";
import { flavourLabel, localizeSettings } from "@/lib/i18n/content";
import { fmt, formatDay, formatInstantDate, formatMoney } from "@/lib/i18n/format";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { acceptQuoteAction, startCheckout } from "../../actions";

export async function generateMetadata() {
  return { title: (await getDictionary()).meta.order, robots: { index: false, follow: false } };
}

const STEPS: OrderStatus[] = ["requested", "quoted", "awaiting_deposit", "confirmed", "in_production", "ready", "fulfilled"];

export default async function TrackPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const tt = t.track;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const hash = hashToken(token);
  const data = (await pageStoreFor({ trackingHashes: [hash], catalogue: true })).read((s) => {
    const order = findOrderByTokenHash(s, hash);
    if (!order) return null;
    const payments = s.payments.filter((p) => p.orderId === order.id && p.state === "succeeded" && !!p.verifiedAt);
    const documents = s.invoices.filter((i) => i.orderId === order.id).map((i) => ({ id: i.id, number: i.number, kind: i.kind, issuedAt: i.issuedAt }));
    const products = s.products.filter((p) => order.items.some((i) => i.productId === p.id));
    return { ...orderBalance(s, order.id), payments, documents, products, settings: localizeSettings(s.settings, locale) };
  });
  if (!data) notFound();
  const { order, paidCents, outstandingCents, dueNowCents, settings, payments, documents, products } = data;
  const quote = order.quotes.filter((q) => !q.superseded).at(-1);
  const quoteExpired = quote ? new Date(quote.expiresAt) < new Date() : false;
  const steps = order.kind === "standard" ? STEPS.filter((s) => s !== "requested" && s !== "quoted") : STEPS;
  const current = steps.indexOf(order.status);

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      {sp.placed && <Notice>{fmt(tt.placed, { minutes: settings.holdMinutes })}</Notice>}
      {sp.sent && <Notice>{tt.sent}</Notice>}
      {sp.paid && <Notice>{tt.paid}</Notice>}
      {sp.accepted && <Notice>{tt.accepted}</Notice>}
      {sp.error && <Notice tone="error">{sp.error}</Notice>}

      <p className="eyebrow">{fmt(tt.order, { number: order.number })}</p>
      <h1 className="mt-2 font-display text-5xl">{t.status[order.status]}</h1>
      <p className="mt-2 text-muted-foreground">{fmt(tt.on, { fulfillment: order.fulfillment === "delivery" ? t.common.delivery : t.common.pickup, date: formatDay(order.requestedDate, locale) })}</p>

      {order.status !== "cancelled" && (
        <ol className="mt-8 flex flex-wrap gap-x-2 gap-y-3 text-xs" aria-label={tt.progress}>
          {steps.map((s, i) => (
            <li key={s} aria-current={i === current ? "step" : undefined} className={`rounded-full px-3 py-1.5 ${i < current ? "bg-sage text-ivory" : i === current ? "bg-rose text-white" : "border border-line bg-ivory text-muted-foreground"}`}>
              {t.status[s]}
            </li>
          ))}
        </ol>
      )}

      <section className="mt-10 border border-line bg-ivory p-6">
        <h2 className="font-display text-2xl">{tt.details}</h2>
        {order.items.length > 0 ? (
          <ul className="mt-4 divide-y divide-line text-sm">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex justify-between gap-4 py-2">
                <span>{i.quantity} × {i.name}, {i.variantLabel}{i.flavour ? `, ${flavourLabel(products.find((p) => p.id === i.productId), i.flavour, locale)}` : ""}{i.inscription ? ` · “${i.inscription}”` : ""}</span>
                <span>{formatCAD(i.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 whitespace-pre-line text-sm">{order.description}</p>
        )}
        {order.media.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{fmt(tt.photosReceived, { n: order.media.length })}</p>}

        {quote && !order.totals && (
          <div className="mt-6 border border-line bg-card p-4">
            <h3 className="font-semibold">{fmt(tt.yourQuote, { version: quote.version })}</h3>
            <ul className="mt-2 text-sm">{quote.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.description}</span><span>{formatCAD(l.amountCents)}</span></li>)}</ul>
            <p className="mt-2 text-sm">{settings.taxLabel} {formatCAD(quote.totals.taxCents)} · <strong>{tt.total} {formatCAD(quote.totals.totalCents)}</strong> · {tt.deposit} {formatCAD(quote.totals.depositCents)}</p>
            {quote.notes && <p className="mt-2 text-sm text-muted-foreground">{quote.notes}</p>}
            {quoteExpired ? (
              <p className="mt-3 text-sm text-rose-deep">{tt.quoteExpired}</p>
            ) : (
              <form action={acceptQuoteAction.bind(null, token, quote.id)} className="mt-4">
                <Button className="rounded-full">{tt.acceptQuote}</Button>
                <p className="mt-2 text-xs text-muted-foreground">{fmt(tt.validUntil, { date: formatInstantDate(quote.expiresAt, locale) })}</p>
              </form>
            )}
          </div>
        )}

        {order.totals && (
          <dl className="mt-6 grid gap-1 text-sm">
            <Row k={tt.subtotal} v={formatCAD(order.totals.subtotalCents)} />
            {order.totals.discountCents > 0 && <Row k={tt.discount} v={`−${formatCAD(order.totals.discountCents)}`} />}
            {order.totals.deliveryCents > 0 && <Row k={tt.delivery} v={formatCAD(order.totals.deliveryCents)} />}
            <Row k={settings.taxLabel} v={formatCAD(order.totals.taxCents)} />
            <Row k={tt.total} v={formatCAD(order.totals.totalCents)} strong />
            <Row k={tt.depositRequired} v={formatCAD(order.totals.depositCents)} />
            <Row k={tt.paidLabel} v={formatCAD(paidCents)} />
            <Row k={tt.balance} v={formatCAD(outstandingCents)} strong />
            {order.balanceDueDate && outstandingCents > 0 && <Row k={tt.balanceDue} v={formatDay(order.balanceDueDate, locale)} />}
          </dl>
        )}
        {payments.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">{tt.paymentsReceived}</h3>
            <ul className="mt-2 text-sm text-muted-foreground">
              {payments.map((p) => <li key={p.id} className="flex justify-between"><span>{formatInstantDate(p.createdAt, locale)} · {tt.methods[p.method]}</span><span>{formatCAD(p.amountCents)}</span></li>)}
            </ul>
          </div>
        )}
      </section>

      {order.totals && dueNowCents > 0 && order.status !== "cancelled" && (
        <section className="mt-6 grid gap-4 border border-line bg-card p-6 md:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl">{order.status === "awaiting_deposit" ? tt.payDeposit : tt.payBalance}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{tt.dueNow} <strong className="text-ink">{formatCAD(dueNowCents)}</strong></p>
            <form action={startCheckout.bind(null, token)} className="mt-4"><Button className="w-full rounded-full">{tt.payCard}</Button></form>
          </div>
          <div className="text-sm text-muted-foreground md:border-l md:border-line md:pl-5">
            <p className="font-semibold text-ink">{tt.interac}</p>
            <p className="mt-1">{fmt(tt.interacBody, { amount: formatCAD(dueNowCents), email: settings.interacEmail, number: order.number })}</p>
            <p className="mt-3 font-semibold text-ink">{tt.cash}</p>
            <p className="mt-1">{tt.cashBody}</p>
          </div>
        </section>
      )}

      {documents.length > 0 && (
        <section className="mt-6" aria-labelledby="docs">
          <h2 id="docs" className="font-display text-2xl">{tt.documents}</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {documents.map((d) => (
              <li key={d.id}>
                <a href={withLocale(locale, `/track/${token}/documents/${d.id}`)} className="flex items-center gap-3 py-3 hover:text-rose">
                  <FileText className="size-4" aria-hidden />
                  <span className="flex-1">{t.docs[d.kind]} {d.number}</span>
                  <span className="text-muted-foreground">{formatInstantDate(d.issuedAt, locale)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-10 text-xs text-muted-foreground">{fmt(tt.questions, { email: settings.contactEmail, number: order.number })}</p>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between ${strong ? "font-semibold" : ""}`}><dt>{k}</dt><dd>{v}</dd></div>;
}
function Notice({ children, tone }: { children: React.ReactNode; tone?: "error" }) {
  return <p role="status" className={`mb-8 px-4 py-3 text-sm ${tone === "error" ? "bg-shell text-rose-deep" : "bg-sage-soft"}`}>{children}</p>;
}
