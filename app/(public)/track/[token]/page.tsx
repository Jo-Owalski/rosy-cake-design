import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readState } from "@/lib/data";
import { hashToken } from "@/lib/domain/tokens";
import { findOrderByTokenHash } from "@/lib/services/orders";
import { orderBalance } from "@/lib/services/payments";
import { formatCAD } from "@/lib/domain/money";
import { formatLocalDate } from "@/lib/domain/dates";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/domain/orders";
import { acceptQuoteAction, startCheckout } from "../../actions";

export const metadata = { title: "Your order", robots: { index: false, follow: false } };

const STEPS: OrderStatus[] = ["requested", "quoted", "awaiting_deposit", "confirmed", "in_production", "ready", "fulfilled"];
const DOC_LABEL = { quote: "Quotation", invoice: "Invoice", receipt: "Payment receipt", final_invoice: "Final paid invoice" } as const;

export default async function TrackPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const data = await readState((s) => {
    const order = findOrderByTokenHash(s, hashToken(token));
    if (!order) return null;
    const payments = s.payments.filter((p) => p.orderId === order.id && p.state === "succeeded" && !!p.verifiedAt);
    const documents = s.invoices.filter((i) => i.orderId === order.id).map((i) => ({ id: i.id, number: i.number, kind: i.kind, issuedAt: i.issuedAt }));
    return { ...orderBalance(s, order.id), payments, documents, settings: s.settings };
  });
  if (!data) notFound();
  const { order, paidCents, outstandingCents, dueNowCents, settings, payments, documents } = data;
  const quote = order.quotes.filter((q) => !q.superseded).at(-1);
  const quoteExpired = quote ? new Date(quote.expiresAt) < new Date() : false;
  const steps = order.kind === "standard" ? STEPS.filter((s) => s !== "requested" && s !== "quoted") : STEPS;
  const current = steps.indexOf(order.status);

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      {sp.placed && <Notice>Order received. Pay the deposit below to confirm your date. The hold lasts {settings.holdMinutes} minutes.</Notice>}
      {sp.sent && <Notice>Request sent. We&apos;ll review it and send a quote here. Bookmark this page: it&apos;s your private link.</Notice>}
      {sp.paid && <Notice>Thank you. Your payment is being confirmed. This page updates once the payment provider confirms it.</Notice>}
      {sp.accepted && <Notice>Quote accepted. Pay the deposit to confirm your date.</Notice>}
      {sp.error && <Notice tone="error">{sp.error}</Notice>}

      <p className="eyebrow">Order {order.number}</p>
      <h1 className="mt-2 font-display text-5xl">{order.status === "cancelled" ? "Cancelled" : ORDER_STATUS_LABEL[order.status]}</h1>
      <p className="mt-2 text-muted-foreground">{order.fulfillment === "delivery" ? "Delivery" : "Pickup"} on {formatLocalDate(order.requestedDate)}</p>

      {order.status !== "cancelled" && (
        <ol className="mt-8 flex flex-wrap gap-x-2 gap-y-3 text-xs" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === current ? "step" : undefined} className={`rounded-full px-3 py-1.5 ${i < current ? "bg-sage text-ivory" : i === current ? "bg-rose text-white" : "border border-line bg-ivory text-muted-foreground"}`}>
              {ORDER_STATUS_LABEL[s]}
            </li>
          ))}
        </ol>
      )}

      <section className="mt-10 border border-line bg-ivory p-6">
        <h2 className="font-display text-2xl">Details</h2>
        {order.items.length > 0 ? (
          <ul className="mt-4 divide-y divide-line text-sm">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex justify-between gap-4 py-2">
                <span>{i.quantity} × {i.name}, {i.variantLabel}{i.flavour ? `, ${i.flavour}` : ""}{i.inscription ? ` · “${i.inscription}”` : ""}</span>
                <span>{formatCAD(i.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 whitespace-pre-line text-sm">{order.description}</p>
        )}
        {order.media.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{order.media.length} inspiration photo(s) received.</p>}

        {quote && !order.totals && (
          <div className="mt-6 border border-line bg-card p-4">
            <h3 className="font-semibold">Your quote (version {quote.version})</h3>
            <ul className="mt-2 text-sm">{quote.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.description}</span><span>{formatCAD(l.amountCents)}</span></li>)}</ul>
            <p className="mt-2 text-sm">{settings.taxLabel} {formatCAD(quote.totals.taxCents)} · <strong>Total {formatCAD(quote.totals.totalCents)}</strong> · Deposit {formatCAD(quote.totals.depositCents)}</p>
            {quote.notes && <p className="mt-2 text-sm text-muted-foreground">{quote.notes}</p>}
            {quoteExpired ? (
              <p className="mt-3 text-sm text-rose-deep">This quote expired. Contact us for an updated quote.</p>
            ) : (
              <form action={acceptQuoteAction.bind(null, token, quote.id)} className="mt-4">
                <Button className="rounded-full">Accept quote</Button>
                <p className="mt-2 text-xs text-muted-foreground">Valid until {new Date(quote.expiresAt).toLocaleDateString("en-CA", { timeZone: "America/Edmonton" })}.</p>
              </form>
            )}
          </div>
        )}

        {order.totals && (
          <dl className="mt-6 grid gap-1 text-sm">
            <Row k="Subtotal" v={formatCAD(order.totals.subtotalCents)} />
            {order.totals.discountCents > 0 && <Row k="Discount" v={`−${formatCAD(order.totals.discountCents)}`} />}
            {order.totals.deliveryCents > 0 && <Row k="Delivery" v={formatCAD(order.totals.deliveryCents)} />}
            <Row k={settings.taxLabel} v={formatCAD(order.totals.taxCents)} />
            <Row k="Total" v={formatCAD(order.totals.totalCents)} strong />
            <Row k="Deposit required" v={formatCAD(order.totals.depositCents)} />
            <Row k="Paid" v={formatCAD(paidCents)} />
            <Row k="Balance" v={formatCAD(outstandingCents)} strong />
            {order.balanceDueDate && outstandingCents > 0 && <Row k="Balance due by" v={formatLocalDate(order.balanceDueDate)} />}
          </dl>
        )}
        {payments.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">Payments received</h3>
            <ul className="mt-2 text-sm text-muted-foreground">
              {payments.map((p) => <li key={p.id} className="flex justify-between"><span>{new Date(p.createdAt).toLocaleDateString("en-CA", { timeZone: "America/Edmonton" })} · {p.method}</span><span>{formatCAD(p.amountCents)}</span></li>)}
            </ul>
          </div>
        )}
      </section>

      {order.totals && dueNowCents > 0 && order.status !== "cancelled" && (
        <section className="mt-6 grid gap-4 border border-line bg-card p-6 md:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl">{order.status === "awaiting_deposit" ? "Pay your deposit" : "Pay the balance"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Amount due now: <strong className="text-ink">{formatCAD(dueNowCents)}</strong></p>
            <form action={startCheckout.bind(null, token)} className="mt-4"><Button className="w-full rounded-full">Pay by card</Button></form>
          </div>
          <div className="text-sm text-muted-foreground md:border-l md:border-line md:pl-5">
            <p className="font-semibold text-ink">Interac e-Transfer</p>
            <p className="mt-1">Send {formatCAD(dueNowCents)} to {settings.interacEmail} with message <strong>{order.number}</strong>. We confirm it manually once we see it in our account; it isn&apos;t marked paid before then.</p>
            <p className="mt-3 font-semibold text-ink">Cash</p>
            <p className="mt-1">Accepted at pickup for the balance.</p>
          </div>
        </section>
      )}

      {documents.length > 0 && (
        <section className="mt-6" aria-labelledby="docs">
          <h2 id="docs" className="font-display text-2xl">Documents</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {documents.map((d) => (
              <li key={d.id}>
                <a href={`/track/${token}/documents/${d.id}`} className="flex items-center gap-3 py-3 hover:text-rose">
                  <FileText className="size-4" aria-hidden />
                  <span className="flex-1">{DOC_LABEL[d.kind]} {d.number}</span>
                  <span className="text-muted-foreground">{new Date(d.issuedAt).toLocaleDateString("en-CA", { timeZone: "America/Edmonton" })}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-10 text-xs text-muted-foreground">Questions? Email {settings.contactEmail} and mention {order.number}.</p>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between ${strong ? "font-semibold" : ""}`}><dt>{k}</dt><dd>{v}</dd></div>;
}
function Notice({ children, tone }: { children: React.ReactNode; tone?: "error" }) {
  return <p role="status" className={`mb-8 px-4 py-3 text-sm ${tone === "error" ? "bg-shell text-rose-deep" : "bg-sage-soft"}`}>{children}</p>;
}
