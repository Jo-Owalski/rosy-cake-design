import { getAdmin } from "@/lib/auth/admin";
import { storeFor } from "@/lib/db/repos";
import { getObject } from "@/lib/storage";

/** Private customer media: owner only, never cached publicly, served with a locked-down CSP. */
export async function GET(_req: Request, { params }: { params: Promise<{ orderId: string; mediaId: string }> }) {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  const { orderId, mediaId } = await params;
  const media = (await storeFor({ orderIds: [orderId] })).read((s) => s.orders.find((o) => o.id === orderId)?.media.find((m) => m.id === mediaId));
  if (!media) return new Response("Not found", { status: 404 });
  const data = await getObject("private", media.storageKey);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), { headers: { "Content-Type": media.contentType, "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'", "X-Content-Type-Options": "nosniff" } });
}
