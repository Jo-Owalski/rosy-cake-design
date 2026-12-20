import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

type Params = Record<string, string | undefined>;
const href = (base: string, params: Params, changes: Params) => {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...changes })) if (v) next.set(k, v);
  return `${base}${next.size ? `?${next}` : ""}`;
};

/** Column header that toggles ?sort=key / ?sort=-key (server-side sorting). */
export function SortHeader({ label, sortKey, current, base, params, sortLabel }: { label: string; sortKey: string; current: string; base: string; params: Params; sortLabel: string }) {
  const active = current === sortKey || current === `-${sortKey}`;
  const desc = current === `-${sortKey}`;
  const Icon = !active ? ArrowUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <Link href={href(base, params, { sort: active && !desc ? `-${sortKey}` : sortKey, page: undefined })} scroll={false} className="inline-flex items-center gap-1 rounded hover:text-foreground" aria-label={fmt(sortLabel, { column: label })} aria-sort={active ? (desc ? "descending" : "ascending") : undefined}>
      {label}<Icon className={cn("size-3.5", !active && "opacity-40")} aria-hidden />
    </Link>
  );
}

/** "12 contacts · Page 1 of 3" with previous/next links (pages of 20). */
export function Pagination({ page, pages, total, base, params, labels }: { page: number; pages: number; total: number; base: string; params: Params; labels: { total: string; page: string; previous: string; next: string } }) {
  return (
    <nav className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground" aria-label={fmt(labels.page, { page, pages })}>
      <span>{fmt(labels.total, { n: total })}</span>
      <div className="flex items-center gap-2">
        <span>{fmt(labels.page, { page, pages })}</span>
        <Button asChild={page > 1} variant="outline" size="sm" disabled={page <= 1} aria-label={labels.previous}>
          {page > 1 ? <Link href={href(base, params, { page: String(page - 1) })} scroll={false}><ChevronLeft className="size-4" />{labels.previous}</Link> : <span><ChevronLeft className="size-4" />{labels.previous}</span>}
        </Button>
        <Button asChild={page < pages} variant="outline" size="sm" disabled={page >= pages} aria-label={labels.next}>
          {page < pages ? <Link href={href(base, params, { page: String(page + 1) })} scroll={false}>{labels.next}<ChevronRight className="size-4" /></Link> : <span>{labels.next}<ChevronRight className="size-4" /></span>}
        </Button>
      </div>
    </nav>
  );
}

export function TableEmpty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="grid place-items-center gap-3 rounded-lg border border-dashed border-line bg-card px-4 py-10 text-center text-sm text-muted-foreground">
      <p>{children}</p>
      {action}
    </div>
  );
}
