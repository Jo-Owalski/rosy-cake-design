"use client";

import { useState } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FormDialog } from "@/components/admin/form-dialog";

export type RowAction =
  | { kind: "dialog"; label: string; title: string; sheet?: boolean; content: React.ReactNode }
  | { kind: "link"; label: string; href: string }
  | { kind: "copy"; label: string; value: string; done: string }
  | { kind: "separator" };

/** "⋯" menu at the end of a row. Dialog items open a FormDialog (server action forms inside). */
export function RowActions({ label, actions }: { label: string; actions: RowAction[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-9" aria-label={label}><MoreHorizontal className="size-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {actions.map((a, i) =>
            a.kind === "separator" ? <DropdownMenuSeparator key={i} />
            : a.kind === "link" ? <DropdownMenuItem key={i} asChild><Link href={a.href}>{a.label}</Link></DropdownMenuItem>
            : a.kind === "copy" ? <DropdownMenuItem key={i} onSelect={() => void navigator.clipboard.writeText(a.value).then(() => toast.success(a.done))}>{a.label}</DropdownMenuItem>
            : <DropdownMenuItem key={i} onSelect={() => setOpen(i)}>{a.label}</DropdownMenuItem>,
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {actions.map((a, i) =>
        a.kind === "dialog" ? (
          <FormDialog key={i} kind={a.sheet ? "sheet" : "dialog"} title={a.title} open={open === i} onOpenChange={(v) => setOpen(v ? i : null)}>
            {a.content}
          </FormDialog>
        ) : null,
      )}
    </>
  );
}
