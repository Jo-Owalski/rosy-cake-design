import { notFound } from "next/navigation";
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

export default async function TrackPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const data = await readState((s) => {
    const order = findOrderByTokenHash(s, hashToken(token));
    if (!order) return null;
    return { ...orderBalance(s, order.id), settings: s.settings };
  });
  if (!data) notFound();
  const { order, paidCents, outstandingCents, dueNowCents, settings } = data;
  const quote = order.quotes.filter((q) => !q.superseded).at(-1);
  const quoteExpired = quote ? new Date(quote.expiresAt) < new Date() : false;
  const steps = order.kind === "standard" ? STEPS.filter((s) => s !== "requested" && s !== "quoted") : STEPS;
  const current = steps.indexOf(order.status);

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      {sp.placed && <Notice>Order received. Pay the deposit below to confirm your date — the hold lasts {settings.holdMinutes} minutes.</Notice>}
      {sp.sent && <Notice>Request sent. We&apos;ll review it and send a quote here. Bookmark this page — it&apos;s your private link.</Notice>}
      {sp.paid && <Notice>Thank you — your payment is being confirmed. This page updates once the payment provider confirms it.</Notice>}
      {sp.accepted && <Notice>Quote accepted. Pay the deposit to confirm your date.</Notice>}
      {sp.error && <Notice tone="error">{sp.error}</Notice>}

      <p className="eyebrow">Order {order.number}</p>
      <h1 className="mt-2 font-display text-5xl">{order.status === "cancelled" ? "Cancelled" : ORDER_STATUS_LABEL[order.status]}</h1>
      <p className="mt-2 text-muted">{order.fulfillment === "delivery" ? "Delivery" : "Pickup"} on {formatLocalDate(order.requestedDate)}</p>

      {order.status !== "cancelled" && (
        <ol className="mt-8 flex flex-wrap gap-x-2 gap-y-3 text-xs" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === current ? "step" : undefined} className={`rounded-full px-3 py-1.5 ${i < current ? "bg-sage text-ivory" : i === current ? "bg-rose text-white" : "bg-ivory border border-line text-muted"}`}>
              {ORDER_STATUS_LABEL[s]}
            </li>
          ))}
        </ol>
      )}

      <section className="mt-10 rounded-2xl border border-line bg-ivory p-6">
        <h2 className="font-display text-2xl">Details</h2>
        {order.items.length > 0 ? (
          <ul className="mt-4 divide-y divide-line text-sm">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex justify-between gap-4 py-2">
                <span>{i.quantity} × {i.name} — {i.variantLabel}{i.flavour ? `, ${i.flavour}` : ""}{i.inscription ? ` · “${i.inscription}”` : ""}</span>
                <span>{formatCAD(i.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm whitespace-pre-line">{order.description}</p>
        )}
        {order.media.length > 0 && <p className="mt-3 text-xs text-muted">{order.media.length} inspiration photo(s) received.</p>}

        {quote && !order.totals && (
          <div className="mt-6 rounded-xl bg-white p-4 border border-line">
            <h3 className="font-semibold">Your quote (version {quote.version})</h3>
            <ul className="mt-2 text-sm">{quote.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.description}</span><span>{formatCAD(l.amountCents)}</span></li>)}</ul>
            <p className="mt-2 text-sm">Tax {formatCAD(quote.totals.taxCents)} · <strong>Total {formatCAD(quote.totals.totalCents)}</strong> · Deposit {formatCAD(quote.totals.depositCents)}</p>
            {quote.notes && <p className="mt-2 text-sm text-muted">{quote.notes}</p>}
            {quoteExpired ? (
              <p className="mt-3 text-sm text-rose-deep">This quote expired. Contact us for an updated quote.</p>
            ) : (
              <form action={acceptQuoteAction.bind(null, token, quote.id)} className="mt-4">
                <button className="btn btn-primary">Accept quote</button>
                <p className="mt-2 text-xs text-muted">Valid until {new Date(quote.expiresAt).toLocaleDateString("en-CA", { timeZone: "America/Edmonton" })}.</p>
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
            <Row k="Paid" v={formatCAD(paidCents)} />
            <Row k="Balance" v={formatCAD(outstandingCents)} strong />
          </dl>
        )}
      </section>

      {order.totals && dueNowCents > 0 && order.status !== "cancelled" && (
        <section className="mt-6 grid gap-4 rounded-2xl border border-line bg-white p-6 md:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl">{order.status === "awaiting_deposit" ? "Pay your deposit" : "Pay the balance"}</h2>
            <p className="mt-1 text-sm text-muted">Amount due now: <strong className="text-ink">{formatCAD(dueNowCents)}</strong>{order.balanceDueDate && order.status !== "awaiting_deposit" ? ` · due by ${formatLocalDate(order.balanceDueDate)}` : ""}</p>
            <form action={startCheckout.bind(null, token)} className="mt-4"><button className="btn btn-primary w-full">Pay by card</button></form>
          </div>
          <div className="text-sm text-muted md:border-l md:border-line md:pl-5">
            <p className="font-semibold text-ink">Interac e-Transfer</p>
            <p className="mt-1">Send {formatCAD(dueNowCents)} to {settings.interacEmail} with message <strong>{order.number}</strong>. We confirm it manually.</p>
            <p className="mt-3 font-semibold text-ink">Cash</p>
            <p className="mt-1">Accepted at pickup for the balance.</p>
          </div>
        </section>
      )}
      <p className="mt-10 text-xs text-muted">Questions? Email {settings.contactEmail} and mention {order.number}.</p>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between ${strong ? "font-semibold" : ""}`}><dt>{k}</dt><dd>{v}</dd></div>;
}
function Notice({ children, tone }: { children: React.ReactNode; tone?: "error" }) {
  return <p role="status" className={`mb-8 rounded-xl px-4 py-3 text-sm ${tone === "error" ? "bg-shell text-rose-deep" : "bg-sage-soft"}`}>{children}</p>;
}
