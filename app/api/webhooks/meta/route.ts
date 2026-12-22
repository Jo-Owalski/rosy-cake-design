import { after, NextResponse } from "next/server";
import { storeFor } from "@/lib/db/repos";
import { safeEqual } from "@/lib/domain/tokens";
import { sniffImage } from "@/lib/domain/uploads";
import { credential, getWhatsAppProvider } from "@/lib/providers";
import { normalizeMetaContactSync, normalizeMetaHistory, normalizeMetaStatuses, normalizeMetaWebhook, verifyMetaSignature } from "@/lib/providers/whatsapp";
import { importContacts, importHistory } from "@/lib/services/whatsapp-connection";
import { applyStatuses, handleInbound } from "@/lib/services/conversations";
import { newId } from "@/lib/services/common";
import { generateAssistantReply } from "@/lib/ai/assistant";
import { putObject } from "@/lib/storage";

/** Subscription challenge (GET). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const verify = await credential("META_VERIFY_TOKEN");
  if (verify && url.searchParams.get("hub.mode") === "subscribe" && safeEqual(url.searchParams.get("hub.verify_token") ?? "", verify)) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/**
 * Signed event delivery (POST). Verify X-Hub-Signature-256 on the raw body, acknowledge
 * immediately, then process after the response (next/server `after`). Processing is
 * idempotent on the provider message id, so Meta retries are harmless.
 * Not tested against Meta yet: needs a WhatsApp Business account and app secret.
 */
export async function POST(req: Request) {
  const appSecret = await credential("META_APP_SECRET");
  if (!appSecret) return NextResponse.json({ error: "WhatsApp not configured" }, { status: 503 });
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), appSecret)) return new Response("Invalid signature", { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const inbound = normalizeMetaWebhook(payload);
  const statuses = normalizeMetaStatuses(payload);
  // Coexistence (WhatsApp Business app kept on the phone): shared history and the app's contacts.
  const history = normalizeMetaHistory(payload);
  const contacts = normalizeMetaContactSync(payload);

  after(async () => {
    await importCoexistence(history, contacts);
    const provider = await getWhatsAppProvider();
    const gatewayKey = await credential("AI_GATEWAY_API_KEY");
    if (statuses.length) await applyStatuses(await storeFor({ providerMessageIds: statuses.map((st) => st.providerMessageId) }), statuses);
    for (const msg of inbound) {
      try {
        // The sender, their conversation (with messages) and open requests; the event key for idempotency.
        const store = await storeFor({
          contactNumbers: [msg.fromE164],
          contactConversations: "with-messages",
          contactOrders: true,
          providerMessageIds: [msg.providerMessageId],
          webhookKeys: [`meta-msg:${msg.providerMessageId}`],
        });
        await handleInbound(store, msg, {
          provider,
          reply: (args) => generateAssistantReply(store, { ...args, gatewayKey, load: storeFor }),
          storeMedia: async (mediaId) => {
            const file = await provider.downloadMedia(mediaId);
            const type = sniffImage(file.bytes.subarray(0, 16));
            if (!type || file.bytes.length > 8 * 1024 * 1024) return null; // images only, size-capped
            const key = newId("wam");
            await putObject("private", key, file.bytes, type);
            return key;
          },
        });
      } catch (e) {
        console.error("whatsapp inbound failed", msg.providerMessageId, e instanceof Error ? e.message : "unknown");
      }
    }
  });
  return NextResponse.json({ received: inbound.length, statuses: statuses.length });
}

/** History and contacts, grouped per customer so each write stays small; retried once (parallel chunks). */
async function importCoexistence(history: ReturnType<typeof normalizeMetaHistory>, contacts: ReturnType<typeof normalizeMetaContactSync>) {
  const run = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch {
      try {
        await fn();
      } catch (e) {
        console.error(`whatsapp ${label} import failed`, e instanceof Error ? e.message : "unknown");
      }
    }
  };
  if (contacts.length) {
    await run("contacts", async () => {
      const store = await storeFor({ contactNumbers: contacts.map((c) => c.e164) });
      await store.tx((s) => importContacts(s, contacts));
    });
  }
  const byCustomer = new Map<string, typeof history.messages>();
  for (const m of history.messages) byCustomer.set(m.customerE164, [...(byCustomer.get(m.customerE164) ?? []), m]);
  const info = { progress: history.progress, phase: history.phase, declined: history.declined };
  if (!byCustomer.size && (history.progress !== null || history.declined)) {
    await run("history status", async () => (await storeFor({})).tx((s) => importHistory(s, [], info)));
  }
  let first = true;
  for (const [customer, messages] of byCustomer) {
    const chunkInfo = first ? info : { progress: null, phase: null, declined: false };
    first = false;
    await run("history", async () => {
      const store = await storeFor({ contactNumbers: [customer], contactConversations: true, providerMessageIds: messages.map((m) => m.providerMessageId) });
      await store.tx((s) => importHistory(s, messages, chunkInfo));
    });
  }
}
