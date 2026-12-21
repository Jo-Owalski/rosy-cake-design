import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { withinServiceWindow } from "@/lib/services/conversations";
import { cn } from "@/lib/utils";
import { localeHref } from "@/lib/i18n/server";
import { getAdminDictionary } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).conversations.title };
}

export default async function Conversations({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const L = await localeHref();
  const t = (await getAdminDictionary()).conversations;
  const { mode } = await searchParams;
  const rows = await readAdminScope({ allConversations: true }, (s) =>
    s.conversations
      .filter((c) => !mode || c.mode === mode)
      .map((c) => ({ c, contact: s.contacts.find((x) => x.id === c.contactId), last: s.messages.filter((m) => m.conversationId === c.id).at(-1) }))
      .sort((a, b) => b.c.updatedAt.localeCompare(a.c.updatedAt)),
  );
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <nav className="mb-4 flex gap-4 text-sm" aria-label={t.filter}>
        {[["", t.all], ["human", t.waiting], ["auto", t.assistant]].map(([v, l]) => (
          <Link key={v} href={L(v ? `/admin/conversations?mode=${v}` : "/admin/conversations")} className={cn("pb-1", (mode ?? "") === v ? "border-b-2 border-rose font-semibold" : "text-muted-foreground")}>{l}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <Empty>{t.none}</Empty> : (
        <div className="border border-line bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>{t.contact}</TableHead><TableHead>{t.lastMessage}</TableHead><TableHead>{t.mode}</TableHead><TableHead>{t.window}</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map(({ c, contact, last }) => (
                <TableRow key={c.id}>
                  <TableCell><Link className="font-medium hover:underline" href={L(`/admin/conversations/${c.id}`)}>{contact?.name ?? t.unknown}</Link><span className="block text-xs text-muted-foreground">{contact?.phoneE164}</span></TableCell>
                  <TableCell className="max-w-[22rem] truncate text-sm">{last ? `${last.direction === "in" ? "" : t.youAssistant}${last.body}` : "–"}</TableCell>
                  <TableCell><StatusBadge status={c.mode} /></TableCell>
                  <TableCell className="text-xs">{withinServiceWindow(c) ? t.open : t.closed}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
