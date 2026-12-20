"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/admin/select-class";
import { cn } from "@/lib/utils";

export type FilterDef = { key: string; label: string; options?: { value: string; label: string }[]; type?: "select" | "date" };

/**
 * Data-table toolbar: debounced search and filter selects, all kept in the URL (?q=&tag=…) so the
 * server renders the filtered page (Commerce pattern). Changing a filter returns to page 1.
 */
export function DataTableToolbar({ searchLabel, searchPlaceholder, filters, resetLabel }: { searchLabel: string; searchPlaceholder: string; filters: FilterDef[]; resetLabel: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const push = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const onSearch = (v: string) => {
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => push({ q: v.trim() }), 300);
  };
  const active = ["q", ...filters.map((f) => f.key)].some((k) => params.get(k));

  return (
    <div className={cn("mb-3 flex flex-wrap items-end gap-2", pending && "opacity-70")} aria-busy={pending || undefined}>
      <div className="relative w-full sm:w-64">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={q} onChange={(e) => onSearch(e.target.value)} placeholder={searchPlaceholder} aria-label={searchLabel} className="h-9 bg-card pl-8" />
      </div>
      {filters.map((f) => (
        <label key={f.key} className="grid gap-1 text-xs text-muted-foreground">
          <span className="sr-only sm:not-sr-only">{f.label}</span>
          {f.type === "date" ? (
            <Input type="date" value={params.get(f.key) ?? ""} onChange={(e) => push({ [f.key]: e.target.value })} className="h-9 w-auto bg-card" aria-label={f.label} />
          ) : (
            <select value={params.get(f.key) ?? ""} onChange={(e) => push({ [f.key]: e.target.value })} className={cn(selectClass, "w-auto min-w-32")} aria-label={f.label}>
              {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </label>
      ))}
      {active && (
        <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => { setQ(""); push(Object.fromEntries(["q", ...filters.map((f) => f.key)].map((k) => [k, ""]))); }}>
          <X className="size-4" aria-hidden />{resetLabel}
        </Button>
      )}
    </div>
  );
}
