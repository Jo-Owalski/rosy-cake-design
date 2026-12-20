import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { canSend } from "@/lib/domain/consent";
import { previewContactImport } from "@/lib/services/contacts";
import { commitImportAction, previewImportAction, tagsAction } from "../_actions/customers";
import { fmt } from "@/lib/i18n/format";
import { getAdminDictionary } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).contacts.title };
}

export default async function Contacts({ searchParams }: { searchParams: Promise<{ csv?: string; tags?: string; q?: string }> }) {
  const { csv, tags, q } = await searchParams;
  const query = (q ?? "").toLowerCase().trim();
  const a = await getAdminDictionary();
  const t = a.contacts;
  const data = await readAdmin((s) => {
    const consent = (id: string, ch: "email" | "whatsapp") => canSend(s.consentEvents.filter((e) => e.contactId === id), s.suppressions.filter((x) => x.contactId === id).map((x) => x.channel), ch, "marketing");
    return {
      contacts: s.contacts
        .filter((c) => !query || `${c.name} ${c.email ?? ""} ${c.phoneE164 ?? ""} ${c.tags.join(" ")}`.toLowerCase().includes(query))
        .map((c) => ({ c, email: consent(c.id, "email"), wa: consent(c.id, "whatsapp"), orders: s.orders.filter((o) => o.contactId === c.id).length })),
      rows: csv ? previewContactImport(s, csv) : null,
    };
  });
  const newRows = data.rows?.filter((r) => r.status === "new").length ?? 0;
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <Button asChild variant="outline" size="sm"><a href="/api/admin/contacts-export" download>{t.export}</a></Button>
      </PageHeader>
      <form className="mb-4" role="search"><Input name="q" defaultValue={q} placeholder={t.searchPlaceholder} className="max-w-xs bg-card" aria-label={t.searchLabel} /></form>
      <div className="border border-line bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>{a.common.name}</TableHead><TableHead>{a.common.phone}</TableHead><TableHead>{a.common.email}</TableHead><TableHead>{t.orders}</TableHead><TableHead>{t.consent}</TableHead><TableHead>{t.language}</TableHead><TableHead>{t.tags}</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.contacts.map(({ c, email, wa, orders }) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>{c.phoneE164 ?? "–"}</TableCell>
                <TableCell>{c.email ?? "–"}</TableCell>
                <TableCell>{orders}</TableCell>
                <TableCell className="text-xs">{fmt(t.consentLine, { email: email ? t.yes : t.no, wa: wa ? t.yes : t.no })}</TableCell>
                <TableCell className="text-xs">{a.languages[c.preferredLocale ?? "en"]}</TableCell>
                <TableCell>
                  <form action={tagsAction.bind(null, c.id)} className="flex gap-1">
                    <Input name="tags" defaultValue={c.tags.join(", ")} className="h-8 w-40 text-xs" aria-label={fmt(t.tagsFor, { name: c.name })} />
                    <Button size="sm" variant="ghost">{a.common.save}</Button>
                  </form>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>{t.importTitle}</CardTitle>
          <CardDescription>{t.importDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={previewImportAction} className="grid gap-3">
            <Textarea name="csv" defaultValue={csv ?? "name,phone,email\n"} className="min-h-28 font-mono text-xs" aria-label={t.csv} />
            <Input name="tags" defaultValue={tags} placeholder={t.tagsPlaceholder} className="max-w-sm" aria-label={t.tags} />
            <div><Button variant="outline">{t.preview}</Button></div>
          </form>
          {data.rows && (
            <>
              <Table className="mt-4 text-xs">
                <TableHeader><TableRow><TableHead>{t.line}</TableHead><TableHead>{a.common.name}</TableHead><TableHead>{t.phoneE164}</TableHead><TableHead>{t.result}</TableHead></TableRow></TableHeader>
                <TableBody>{data.rows.map((r) => <TableRow key={r.line}><TableCell>{r.line}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.normalizedPhone ?? r.phone}</TableCell><TableCell>{t.importStatus[r.status]} {r.reason}</TableCell></TableRow>)}</TableBody>
              </Table>
              <form action={commitImportAction} className="mt-4">
                <input type="hidden" name="csv" value={csv} />
                <input type="hidden" name="tags" value={tags ?? ""} />
                <Button disabled={newRows === 0}>{fmt(t.importN, { n: newRows })}</Button>
              </form>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
