import { readState } from "@/lib/data";
import { previewContactImport } from "@/lib/services/contacts";
import { canSend } from "@/lib/domain/consent";
import { Card, PageTitle, StatusBadge } from "@/components/admin";
import { requireAdmin } from "@/lib/auth/admin";
import { redirect } from "next/navigation";

export const metadata = { title: "Contacts" };

async function preview(form: FormData) {
  "use server";
  await requireAdmin();
  const csv = String(form.get("csv") ?? "").slice(0, 20_000);
  redirect(`/admin/contacts?csv=${encodeURIComponent(csv)}`);
}

export default async function Contacts({ searchParams }: { searchParams: Promise<{ csv?: string }> }) {
  const { csv } = await searchParams;
  const data = await readState((s) => ({
    contacts: s.contacts.map((c) => ({
      c,
      email: canSend(s.consentEvents.filter((e) => e.contactId === c.id), s.suppressions.filter((x) => x.contactId === c.id).map((x) => x.channel), "email", "marketing"),
      wa: canSend(s.consentEvents.filter((e) => e.contactId === c.id), s.suppressions.filter((x) => x.contactId === c.id).map((x) => x.channel), "whatsapp", "marketing"),
      orders: s.orders.filter((o) => o.contactId === c.id).length,
    })),
    rows: csv ? previewContactImport(s, csv) : null,
  }));
  return (
    <>
      <PageTitle title="Contacts"><a href="/api/admin/contacts-export" className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm">Export CSV</a></PageTitle>
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="bg-ivory text-left text-xs text-muted"><tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Email</th><th className="p-3">Orders</th><th className="p-3">Marketing consent</th></tr></thead>
          <tbody className="divide-y divide-line">
            {data.contacts.map(({ c, email, wa, orders }) => (
              <tr key={c.id}><td className="p-3">{c.name}</td><td className="p-3">{c.phoneE164 ?? "—"}</td><td className="p-3">{c.email ?? "—"}</td><td className="p-3">{orders}</td><td className="p-3 text-xs">Email {email ? "✓" : "✗"} · WhatsApp {wa ? "✓" : "✗"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <Card title="Import contacts (preview first)" className="mt-8">
        <p className="mb-3 text-sm text-muted">Paste CSV with columns name,phone,email. Nothing is saved at this step. Imported contacts never receive marketing without separately recorded consent.</p>
        <form action={preview} className="grid gap-3">
          <textarea name="csv" defaultValue={csv ?? "name,phone,email\n"} className="input font-mono text-xs" aria-label="CSV" />
          <div><button className="btn btn-ghost">Preview import</button></div>
        </form>
        {data.rows && (
          <table className="mt-4 w-full text-xs">
            <thead className="text-left text-muted"><tr><th className="p-2">Line</th><th className="p-2">Name</th><th className="p-2">Phone (E.164)</th><th className="p-2">Result</th></tr></thead>
            <tbody className="divide-y divide-line">{data.rows.map((r) => <tr key={r.line}><td className="p-2">{r.line}</td><td className="p-2">{r.name}</td><td className="p-2">{r.normalizedPhone ?? r.phone}</td><td className="p-2"><StatusBadge status={r.status.replace(/_/g, " ")} /> {r.reason}</td></tr>)}</tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-muted">Committing an import, tags and segments are next in TASKS.md.</p>
      </Card>
    </>
  );
}
