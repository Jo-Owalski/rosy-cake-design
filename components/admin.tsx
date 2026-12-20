import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/domain/orders";

const TONE: Record<string, string> = {
  requested: "bg-brass/20 text-chocolate",
  quoted: "bg-brass/20 text-chocolate",
  awaiting_deposit: "bg-shell text-rose-deep",
  confirmed: "bg-sage-soft text-[#3f4a32]",
  in_production: "bg-sage-soft text-[#3f4a32]",
  ready: "bg-sage text-ivory",
  fulfilled: "bg-ink/10 text-ink",
  cancelled: "bg-ink/10 text-muted line-through",
  unpaid: "bg-shell text-rose-deep",
  partial: "bg-brass/20 text-chocolate",
  paid: "bg-sage-soft text-[#3f4a32]",
  refunded: "bg-ink/10 text-ink",
  disputed: "bg-rose text-white",
};

export function StatusBadge({ status }: { status: string }) {
  const label = ORDER_STATUS_LABEL[status as OrderStatus] ?? status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status] ?? "bg-ink/10"}`}>{label}</span>;
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-4xl">{title}</h1>
      {children}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-line bg-white p-5 ${className}`}>
      {title && <h2 className="mb-3 font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function Flash({ msg, error }: { msg?: string; error?: string }) {
  if (!msg && !error) return null;
  return <p role="status" className={`mb-4 rounded-xl px-4 py-3 text-sm ${error ? "bg-shell text-rose-deep" : "bg-sage-soft"}`}>{error ?? msg}</p>;
}
