import { NextResponse } from "next/server";
import { storeFor } from "@/lib/db/repos";
import { redeemBySession, redeemDownload } from "@/lib/services/digital";
import { getObject, signedDownloadUrl } from "@/lib/storage";
import { rateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

/**
 * Recipe-book download. Either the emailed link (/api/book/download/<token>) or, right after
 * paying, /api/book/download/now?p=<purchase>&s=<checkout session>. Each counts one download;
 * the file is served through a 5-minute signed link (live) or streamed (mock).
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`book-dl:${ip}`, 20, 10 * 60_000)) return new NextResponse("Too many requests", { status: 429 });
  const url = new URL(req.url);
  const store = await storeFor({ digital: true });
  const result = await store.tx((s) =>
    token === "now" ? redeemBySession(s, url.searchParams.get("p") ?? "", url.searchParams.get("s") ?? "") : redeemDownload(s, token),
  );
  if (!result.ok) {
    const msg = { invalid: "This download link is not valid.", expired: "This download link has expired.", limit: "This link has reached its download limit.", missing: "The file is not available yet." }[result.reason];
    return new NextResponse(`${msg} Write to us and we will send a new link. / Écrivez-nous et nous vous enverrons un nouveau lien.`, { status: result.reason === "invalid" ? 404 : 410, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const filename = `${result.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "recipe-book"} (${result.locale.toUpperCase()}).pdf`;
  const signed = await signedDownloadUrl("private", result.key, 300, filename);
  if (signed) return NextResponse.redirect(signed, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  const bytes = await getObject("private", result.key);
  if (!bytes) return new NextResponse("The file is not available yet.", { status: 410 });
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
