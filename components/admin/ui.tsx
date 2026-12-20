import { Badge } from "@/components/ui/badge";
import { getAdminDictionary } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  requested: "bg-brass/20 text-chocolate",
  quoted: "bg-brass/20 text-chocolate",
  awaiting_deposit: "bg-shell text-rose-deep",
  confirmed: "bg-sage-soft text-[#3f4a32]",
  in_production: "bg-sage-soft text-[#3f4a32]",
  ready: "bg-sage text-ivory",
  fulfilled: "bg-ink/10 text-ink",
  cancelled: "bg-ink/10 text-muted-foreground line-through",
  unpaid: "bg-shell text-rose-deep",
  partial: "bg-brass/20 text-chocolate",
  paid: "bg-sage-soft text-[#3f4a32]",
  refunded: "bg-ink/10 text-ink",
  disputed: "bg-berry text-ivory",
  human: "bg-berry text-ivory",
  auto: "bg-sage-soft text-[#3f4a32]",
  draft: "bg-ink/10 text-ink",
  queued: "bg-brass/20 text-chocolate",
  sent: "bg-sage-soft text-[#3f4a32]",
  failed: "bg-berry text-ivory",
  pending: "bg-brass/20 text-chocolate",
  suppressed: "bg-ink/10 text-muted-foreground",
};

/** Server Component: the label comes from the dashboard dictionary in the URL's language. */
export async function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = (await getAdminDictionary()).status;
  const label = labels[status] ?? (status.charAt(0).toUpperCase() + status.slice(1)).replace(/_/g, " ");
  return <Badge variant="outline" className={cn("border-transparent font-medium", TONE[status] ?? "bg-ink/10")}>{label}</Badge>;
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-4xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="border border-dashed border-line px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function MockNote({ children }: { children: React.ReactNode }) {
  return <p className="border-l-2 border-brass bg-brass/10 px-3 py-2 text-xs text-chocolate">{children}</p>;
}

export const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";
