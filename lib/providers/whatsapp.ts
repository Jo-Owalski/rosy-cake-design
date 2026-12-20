import { createHmac, timingSafeEqual } from "node:crypto";

/** Provider boundary. Meta Cloud API is the only implementation at launch (Evolution later, by decision). */
export interface WhatsAppInbound {
  providerMessageId: string;
  fromE164: string;
  timestamp: string;
  type: "text" | "image" | "other";
  text: string | null;
  mediaId: string | null;
  /** Message sent by the owner from the WhatsApp Business app (coexistence echo). */
  isEcho: boolean;
}

export interface WhatsAppProvider {
  readonly name: "mock" | "meta";
  readonly capabilities: { templates: boolean; media: boolean; echoes: boolean };
  sendText(to: string, body: string): Promise<{ id: string }>;
  /** Utility/transactional templates (allowed outside the 24h customer-service window). */
  sendTemplate(to: string, template: string, lang: string, params: string[]): Promise<{ id: string }>;
  /** Marketing templates. Meta moves these to the Marketing Messages API (Cloud API marketing sunset announced for 2027-10-13). */
  sendMarketingTemplate(to: string, template: string, lang: string, params: string[]): Promise<{ id: string }>;
  sendMedia(to: string, link: string, kind: "image" | "document", caption: string, filename?: string): Promise<{ id: string }>;
  downloadMedia(mediaId: string): Promise<{ bytes: Uint8Array; contentType: string }>;
  normalizeWebhook(payload: unknown): WhatsAppInbound[];
  healthCheck(): Promise<{ ok: boolean; detail: string }>;
}

/** Meta signs the raw body with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

type MetaPayload = {
  entry?: { changes?: { field?: string; value?: { messages?: MetaMsg[]; message_echoes?: MetaMsg[]; statuses?: MetaStatus[] } }[] }[];
};
type MetaStatus = { id: string; status: "sent" | "delivered" | "read" | "failed"; timestamp: string; recipient_id: string };

export interface WhatsAppStatus {
  providerMessageId: string;
  status: "sent" | "delivered" | "read" | "failed";
  at: string;
}

export function normalizeMetaStatuses(payload: unknown): WhatsAppStatus[] {
  const out: WhatsAppStatus[] = [];
  for (const entry of (payload as MetaPayload)?.entry ?? [])
    for (const change of entry.changes ?? [])
      for (const st of change.value?.statuses ?? [])
        out.push({ providerMessageId: st.id, status: st.status, at: new Date(Number(st.timestamp) * 1000).toISOString() });
  return out;
}
type MetaMsg = { id: string; from: string; timestamp: string; type: string; text?: { body: string }; image?: { id: string; caption?: string } };

export function normalizeMetaWebhook(payload: unknown): WhatsAppInbound[] {
  const out: WhatsAppInbound[] = [];
  for (const entry of (payload as MetaPayload)?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const push = (m: MetaMsg, isEcho: boolean) =>
        out.push({
          providerMessageId: m.id,
          fromE164: m.from.startsWith("+") ? m.from : `+${m.from}`,
          timestamp: new Date(Number(m.timestamp) * 1000).toISOString(),
          type: m.type === "text" ? "text" : m.type === "image" ? "image" : "other",
          text: m.text?.body ?? m.image?.caption ?? null,
          mediaId: m.image?.id ?? null,
          isEcho,
        });
      change.value?.messages?.forEach((m) => push(m, false));
      change.value?.message_echoes?.forEach((m) => push(m, true));
    }
  }
  return out;
}

export function mockWhatsAppProvider(record: (to: string, body: string) => Promise<string>): WhatsAppProvider {
  return {
    name: "mock",
    capabilities: { templates: true, media: true, echoes: true },
    sendText: async (to, body) => ({ id: await record(to, body) }),
    sendTemplate: async (to, template, _lang, params) => ({ id: await record(to, `[utility template ${template}] ${params.join(" | ")}`) }),
    sendMarketingTemplate: async (to, template, _lang, params) => ({ id: await record(to, `[marketing template ${template}] ${params.join(" | ")}`) }),
    sendMedia: async (to, link, kind, caption) => ({ id: await record(to, `[${kind}] ${caption} ${link}`) }),
    downloadMedia: async () => {
      throw new Error("Mock provider has no remote media");
    },
    normalizeWebhook: normalizeMetaWebhook,
    healthCheck: async () => ({ ok: true, detail: "Mock provider — nothing is sent" }),
  };
}
