import { storeFor } from "@/lib/db/repos";
import { hashToken } from "@/lib/domain/tokens";
import { findOrderByTokenHash } from "@/lib/services/orders";
import { renderInvoicePdf } from "@/lib/services/invoices";
import { rateLimit } from "@/lib/rate-limit";

/** Customer download of an issued document. Access = possession of the private order token. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`doc:${ip}`, 30, 60_000)) return new Response("Too many requests", { status: 429 });
  const hash = hashToken(token);
  const found = (await storeFor({ trackingHashes: [hash] })).read((s) => {
    const order = findOrderByTokenHash(s, hash);
    const doc = order && s.invoices.find((i) => i.id === id && i.orderId === order.id);
    return doc ? { doc, demo: s.settings.isDemoData } : null;
  });
  if (!found) return new Response("Not found", { status: 404 });
  // Issued documents are immutable snapshots: re-rendering always yields the same content.
  const pdf = await renderInvoicePdf(found.doc, found.demo);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${found.doc.number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
