import { getObject, isSafeKey } from "@/lib/storage";
import { sniffImage } from "@/lib/domain/uploads";

/** Public product photos (catalogue bucket only). Customer uploads are never served here. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isSafeKey(key)) return new Response("Not found", { status: 404 });
  const data = await getObject("catalogue", key);
  const type = data && sniffImage(data.subarray(0, 16));
  if (!data || !type) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
