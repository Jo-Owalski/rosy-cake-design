import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { getStore } from "@/lib/db";
import { env } from "@/lib/config/env";
import { createRequest } from "@/lib/services/orders";
import { DomainError, newId } from "@/lib/services/common";
import { checkUpload, MAX_IMAGES } from "@/lib/domain/uploads";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  kind: z.enum(["custom", "catering"]),
  description: z.string().trim().min(10, "Tell us a little more about what you have in mind.").max(3000),
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  guestCount: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().min(1).max(2000).optional()),
  dietaryNotes: z.string().max(500).optional(),
  fulfillment: z.enum(["pickup", "delivery"]),
  deliveryAddress: z.string().max(200).optional(),
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: z.preprocess((v) => (v === "" ? undefined : v), z.string().email("Enter a valid email").optional()),
  phone: z.preprocess((v) => (v === "" ? undefined : v), z.string().max(30).optional()),
  marketingEmail: z.literal("on").optional(),
});

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`request:${ip}`, 5, 60_000)) return NextResponse.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  const form = await req.formData();
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });

  const photos = form.getAll("photos").filter((v): v is File => typeof v !== "string" && v.size > 0);
  if (photos.length > MAX_IMAGES) return NextResponse.json({ error: `Up to ${MAX_IMAGES} photos.` }, { status: 400 });
  const media: { storageKey: string; contentType: string; bytes: number; source: "website" }[] = [];
  const buffers: { key: string; data: Buffer }[] = [];
  for (const file of photos) {
    const data = Buffer.from(await file.arrayBuffer());
    const check = checkUpload({ size: file.size, type: file.type }, data.subarray(0, 16));
    if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 400 });
    const key = `${newId("upl")}`; // never reuse the client file name
    buffers.push({ key, data });
    media.push({ storageKey: key, contentType: check.type, bytes: file.size, source: "website" });
  }

  try {
    const d = parsed.data;
    const res = await createRequest(getStore(), { ...d, marketingEmail: d.marketingEmail === "on", media });
    // Private storage: outside /public, served only to the authenticated owner.
    const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), env().MOCK_DATA_DIR, "uploads");
    await mkdir(dir, { recursive: true });
    await Promise.all(buffers.map((b) => writeFile(path.join(dir, b.key), b.data)));
    return NextResponse.json({ trackingUrl: `/track/${res.token}?sent=1` }, { status: 201 });
  } catch (e) {
    if (e instanceof DomainError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
