import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/domain/tokens";
import { normalizeMetaWebhook, verifyMetaSignature } from "@/lib/providers/whatsapp";
import { getStore } from "@/lib/db";

/** Subscription challenge (GET) and signed event delivery (POST). Conversation handling is phase 4. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const verify = process.env.META_VERIFY_TOKEN;
  if (verify && url.searchParams.get("hub.mode") === "subscribe" && safeEqual(url.searchParams.get("hub.verify_token") ?? "", verify)) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) return NextResponse.json({ error: "WhatsApp not configured" }, { status: 503 });
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), appSecret)) return new Response("Invalid signature", { status: 401 });
  const messages = normalizeMetaWebhook(JSON.parse(raw));
  await getStore().tx((s) => {
    for (const m of messages) {
      const key = `meta:${m.providerMessageId}`;
      if (!s.webhookEvents.some((e) => e.key === key)) s.webhookEvents.push({ key, receivedAt: new Date().toISOString() });
    }
  });
  // Acknowledge quickly; processing (assistant, media download) runs from durable jobs in phase 4.
  return NextResponse.json({ received: messages.length });
}
