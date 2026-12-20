import { readFile } from "node:fs/promises";
import path from "node:path";
import { isAdmin } from "@/lib/auth/admin";
import { getStore } from "@/lib/db";
import { env } from "@/lib/config/env";

/** Private customer media: owner only, never cached publicly. */
export async function GET(_req: Request, { params }: { params: Promise<{ orderId: string; mediaId: string }> }) {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const { orderId, mediaId } = await params;
  const media = getStore().read((s) => s.orders.find((o) => o.id === orderId)?.media.find((m) => m.id === mediaId));
  if (!media || !/^upl_[a-f0-9]+$/.test(media.storageKey)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.resolve(/*turbopackIgnore: true*/ process.cwd(), env().MOCK_DATA_DIR, "uploads", media.storageKey));
    return new Response(data, { headers: { "Content-Type": media.contentType, "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
