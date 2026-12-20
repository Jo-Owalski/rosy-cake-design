import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { canSend } from "@/lib/domain/consent";
import { previewContactImport } from "@/lib/services/contacts";
import { commitImportAction, previewImportAction, tagsAction } from "../_actions/customers";

export const metadata = { title: "Contacts" };

export default async function Contacts({ searchParams }: { searchParams: Promise<{ csv?: string; tags?: string; q?: string }> }) {
  const { csv, tags, q } = await searchParams;
  const query = (q ?? "").toLowerCase().trim();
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
      <PageHeader title="Contacts" description="Customers from orders, WhatsApp and imports. Marketing is only sent to people with recorded consent.">
        <Button asChild variant="outline" size="sm"><a href="/api/admin/contacts-export">Export CSV</a></Button>
      </PageHeader>
      <form className="mb-4" role="search"><Input name="q" defaultValue={q} placeholder="Search name, phone, email, tag" className="max-w-xs bg-card" aria-label="Search contacts" /></form>
      <div className="border border-line bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Phone</TableHead><TableHead>Email</TableHead><TableHead>Orders</TableHead><TableHead>Marketing consent</TableHead><TableHead>Tags</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.contacts.map(({ c, email, wa, orders }) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>{c.phoneE164 ?? "–"}</TableCell>
                <TableCell>{c.email ?? "–"}</TableCell>
                <TableCell>{orders}</TableCell>
                <TableCell className="text-xs">Email {email ? "yes" : "no"} · WhatsApp {wa ? "yes" : "no"}</TableCell>
                <TableCell>
                  <form action={tagsAction.bind(null, c.id)} className="flex gap-1">
                    <Input name="tags" defaultValue={c.tags.join(", ")} className="h-8 w-40 text-xs" aria-label={`Tags for ${c.name}`} />
                    <Button size="sm" variant="ghost">Save</Button>
                  </form>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Import contacts</CardTitle>
          <CardDescription>Paste CSV with columns name,phone,email. Preview first: nothing is saved until you confirm. Imported contacts never receive marketing without separately recorded consent.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={previewImportAction} className="grid gap-3">
            <Textarea name="csv" defaultValue={csv ?? "name,phone,email\n"} className="min-h-28 font-mono text-xs" aria-label="CSV" />
            <Input name="tags" defaultValue={tags} placeholder="Tags to apply, e.g. wedding-fair-2027" className="max-w-sm" aria-label="Tags" />
            <div><Button variant="outline">Preview import</Button></div>
          </form>
          {data.rows && (
            <>
              <Table className="mt-4 text-xs">
                <TableHeader><TableRow><TableHead>Line</TableHead><TableHead>Name</TableHead><TableHead>Phone (E.164)</TableHead><TableHead>Result</TableHead></TableRow></TableHeader>
                <TableBody>{data.rows.map((r) => <TableRow key={r.line}><TableCell>{r.line}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.normalizedPhone ?? r.phone}</TableCell><TableCell><StatusBadge status={r.status} /> {r.reason}</TableCell></TableRow>)}</TableBody>
              </Table>
              <form action={commitImportAction} className="mt-4">
                <input type="hidden" name="csv" value={csv} />
                <input type="hidden" name="tags" value={tags ?? ""} />
                <Button disabled={newRows === 0}>Import {newRows} new contact(s)</Button>
              </form>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
