import { after, NextResponse } from "next/server";
import { notifyOwnerDevices } from "@/lib/notify/push";
import { siteOpen } from "@/lib/config/env";
import { z } from "zod";
import { newOrderScope, storeFor } from "@/lib/db/repos";
import { createRequest } from "@/lib/services/orders";
import { DomainError, newId } from "@/lib/services/common";
import { checkUpload, MAX_IMAGES } from "@/lib/domain/uploads";
import { rateLimit } from "@/lib/rate-limit";
import { phoneFormFields, refineWhatsapp, whatsappInput } from "@/lib/domain/phone";
import { putObject } from "@/lib/storage";
import { hasLocale, negotiateLocale, withLocale } from "@/lib/i18n/config";
import { translateError } from "@/lib/i18n/errors";

const blank = (v: unknown) => (v === "" || v == null ? undefined : v);
const schema = z.object({
  kind: z.enum(["custom", "catering"]),
  description: z.string().trim().min(10, "Tell us a little more about what you have in mind.").max(3000),
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  guestCount: z.preprocess(blank, z.coerce.number().int().min(1).max(2000).optional()),
  dietaryNotes: z.preprocess(blank, z.string().max(500).optional()),
  fulfillment: z.enum(["pickup", "delivery"]),
  deliveryAddress: z.preprocess(blank, z.string().max(200).optional()),
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: z.preprocess(blank, z.string().email("Enter a valid email").optional()),
  ...phoneFormFields,
  marketingEmail: z.literal("on").optional(),
  locale: z.string().optional(),
}).superRefine(refineWhatsapp);

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const fallback = negotiateLocale(req.headers.get("accept-language"));
  if (!siteOpen()) return NextResponse.json({ error: translateError("Our online shop opens soon. Orders and requests are not open yet. Thank you for your patience!", fallback) }, { status: 403 });
  if (!rateLimit(`request:${ip}`, 5, 60_000)) return NextResponse.json({ error: translateError("Too many requests. Please wait a minute.", fallback) }, { status: 429 });
  const form = await req.formData();
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const sent = fields.locale;
  const locale = hasLocale(sent) ? sent : fallback;
  const tr = (m: string) => translateError(m, locale);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return NextResponse.json({ error: tr(parsed.error.issues[0].message) }, { status: 400 });

  const photos = form.getAll("photos").filter((v): v is File => typeof v !== "string" && v.size > 0);
  if (photos.length > MAX_IMAGES) return NextResponse.json({ error: locale === "fr" ? `Jusqu'à ${MAX_IMAGES} photos.` : `Up to ${MAX_IMAGES} photos.` }, { status: 400 });
  const uploads: { key: string; data: Uint8Array; type: string; bytes: number }[] = [];
  for (const file of photos) {
    const data = new Uint8Array(await file.arrayBuffer());
    const check = checkUpload({ size: file.size, type: file.type }, data.subarray(0, 16));
    if (!check.ok) return NextResponse.json({ error: tr(check.reason) }, { status: 400 });
    uploads.push({ key: newId("upl"), data, type: check.type, bytes: file.size }); // never reuse the client file name
  }

  try {
    // Store first (private bucket), then record: a failed upload never leaves dangling references.
    await Promise.all(uploads.map((u) => putObject("private", u.key, u.data, u.type)));
    const { locale: _ignored, ...d } = parsed.data;
    void _ignored;
    const { whatsappSame: _same, whatsapp: _wa, ...rest } = d;
    void _same;
    void _wa;
    const whatsapp = whatsappInput(d);
    const res = await createRequest(await storeFor(await newOrderScope({ ...rest, whatsapp })), {
      ...rest,
      whatsapp,
      locale,
      marketingEmail: d.marketingEmail === "on",
      media: uploads.map((u) => ({ storageKey: u.key, contentType: u.type, bytes: u.bytes, source: "website" as const })),
    });
    after(() => notifyOwnerDevices({ title: "Nouvelle demande · New request", body: `${res.number} · ${rest.name}`, url: `/fr/admin/orders/${res.orderId}`, tag: res.orderId }).catch(() => undefined));
    return NextResponse.json({ trackingUrl: withLocale(locale, `/track/${res.token}?sent=1`) }, { status: 201 });
  } catch (e) {
    if (e instanceof DomainError) return NextResponse.json({ error: tr(e.message) }, { status: 400 });
    console.error("request failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: tr("Something went wrong. Please try again.") }, { status: 500 });
  }
}
