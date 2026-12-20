import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { withinServiceWindow } from "@/lib/services/conversations";
import { cn } from "@/lib/utils";

export const metadata = { title: "Conversations" };

export default async function Conversations({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  const rows = await readAdmin((s) =>
    s.conversations
      .filter((c) => !mode || c.mode === mode)
      .map((c) => ({ c, contact: s.contacts.find((x) => x.id === c.contactId), last: s.messages.filter((m) => m.conversationId === c.id).at(-1) }))
      .sort((a, b) => b.c.updatedAt.localeCompare(a.c.updatedAt)),
  );
  return (
    <>
      <PageHeader title="Conversations" description="WhatsApp threads. The assistant answers only in Auto mode and only inside Meta's 24-hour window; taking over pauses it." />
      <nav className="mb-4 flex gap-4 text-sm" aria-label="Filter">
        {[["", "All"], ["human", "Waiting for you"], ["auto", "Assistant"]].map(([v, l]) => (
          <Link key={v} href={v ? `/admin/conversations?mode=${v}` : "/admin/conversations"} className={cn("pb-1", (mode ?? "") === v ? "border-b-2 border-rose font-semibold" : "text-muted-foreground")}>{l}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <Empty>No conversations yet.</Empty> : (
        <div className="border border-line bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Contact</TableHead><TableHead>Last message</TableHead><TableHead>Mode</TableHead><TableHead>24 h window</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map(({ c, contact, last }) => (
                <TableRow key={c.id}>
                  <TableCell><Link className="font-medium hover:underline" href={`/admin/conversations/${c.id}`}>{contact?.name ?? "Unknown"}</Link><span className="block text-xs text-muted-foreground">{contact?.phoneE164}</span></TableCell>
                  <TableCell className="max-w-[22rem] truncate text-sm">{last ? `${last.direction === "in" ? "" : "You/assistant: "}${last.body}` : "–"}</TableCell>
                  <TableCell><StatusBadge status={c.mode} /></TableCell>
                  <TableCell className="text-xs">{withinServiceWindow(c) ? "Open" : "Closed (templates only)"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
