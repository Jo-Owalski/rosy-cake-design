import { getAdmin } from "@/lib/auth/admin";
import { storeFor } from "@/lib/db/repos";
import { renderInvoicePdf } from "@/lib/services/invoices";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const { invoice, demo } = (await storeFor({ invoiceIds: [id] })).read((s) => ({ invoice: s.invoices.find((i) => i.id === id), demo: s.settings.isDemoData }));
  if (!invoice) return new Response("Not found", { status: 404 });
  const pdf = await renderInvoicePdf(invoice, demo);
  return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${invoice.number}.pdf"`, "Cache-Control": "private, no-store" } });
}
