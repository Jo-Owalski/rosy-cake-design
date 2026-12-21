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
  /** buttonUrlSuffix fills the dynamic end of the template's URL button (e.g. the pay link token). */
  sendTemplate(to: string, template: string, lang: string, params: string[], buttonUrlSuffix?: string): Promise<{ id: string }>;
  /** Marketing templates. Meta moves these to the Marketing Messages API (Cloud API marketing sunset announced for 2027-10-13). */
  sendMarketingTemplate(to: string, template: string, lang: string, params: string[]): Promise<{ id: string }>;
  sendMedia(to: string, link: string, kind: "image" | "document", caption: string, filename?: string): Promise<{ id: string }>;
  downloadMedia(mediaId: string): Promise<{ bytes: Uint8Array; contentType: string }>;
  normalizeWebhook(payload: unknown): WhatsAppInbound[];
  healthCheck(): Promise<{ ok: boolean; detail: string }>;
}

/** A template as submitted for review (one language). */
export interface TemplateSubmission {
  name: string;
  language: string;
  category: "UTILITY" | "MARKETING";
  bodyText: string;
  examples: string[];
  /** Optional URL button; the url ends with {{1}}, filled per message (Meta requires the domain fixed). */
  button?: { text: string; url: string; example: string };
}
export type MetaTemplateStatus = "pending" | "approved" | "rejected" | "paused" | "not_checked";

/** Template management on the WhatsApp Business Account (separate from sending). */
export interface WhatsAppTemplateManager {
  readonly name: "mock" | "meta";
  submitTemplate(t: TemplateSubmission): Promise<{ id: string; status: MetaTemplateStatus }>;
  getTemplateStatus(name: string): Promise<{ language: string; status: MetaTemplateStatus; id: string; rejectedReason: string | null }[]>;
}

/** Meta's status words → ours. */
export function mapMetaTemplateStatus(raw: string | undefined): MetaTemplateStatus {
  switch ((raw ?? "").toUpperCase()) {
    case "APPROVED": return "approved";
    case "REJECTED": return "rejected";
    case "PAUSED": case "DISABLED": return "paused";
    case "PENDING": case "IN_APPEAL": case "PENDING_DELETION": return "pending";
    default: return "not_checked";
  }
}

/**
 * Mock template manager: nothing leaves the app. Submitting marks a language pending;
 * checking the status of a submitted template returns approved (deterministic for tests and demos).
 */
export function mockTemplateManager(): WhatsAppTemplateManager {
  const submitted = new Map<string, string>();
  return {
    name: "mock",
    async submitTemplate(t) {
      const id = `mock_tpl_${t.name}_${t.language}`;
      submitted.set(`${t.name}:${t.language}`, id);
      return { id, status: "pending" };
    },
    async getTemplateStatus(name) {
      return ["en", "fr"].map((language) => ({ language, status: "approved" as const, id: submitted.get(`${name}:${language}`) ?? `mock_tpl_${name}_${language}`, rejectedReason: null }));
    },
  };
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
type MetaMsg = { id: string; from: string; to?: string; timestamp: string; type: string; text?: { body: string }; image?: { id: string; caption?: string } };

export function normalizeMetaWebhook(payload: unknown): WhatsAppInbound[] {
  const out: WhatsAppInbound[] = [];
  for (const entry of (payload as MetaPayload)?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const push = (m: MetaMsg, isEcho: boolean) => {
        // Echo = the owner wrote from the WhatsApp Business app: "from" is the business, "to" the customer.
        const party = isEcho ? m.to : m.from;
        if (!party || !/^\+?\d{6,20}$/.test(party)) return; // no phone number (username only): not matched to a contact
        if (isEcho && (m.type === "edit" || m.type === "revoke")) return; // edits and deletions in the app are not mirrored
        out.push({
          providerMessageId: m.id,
          fromE164: party.startsWith("+") ? party : `+${party}`,
          timestamp: new Date(Number(m.timestamp) * 1000).toISOString(),
          type: m.type === "text" ? "text" : m.type === "image" ? "image" : "other",
          text: m.text?.body ?? m.image?.caption ?? null,
          mediaId: m.image?.id ?? null,
          isEcho,
        });
      };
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
    sendTemplate: async (to, template, _lang, params, suffix) => ({ id: await record(to, `[utility template ${template}] ${params.join(" | ")}${suffix ? ` [button …/${suffix}]` : ""}`) }),
    sendMarketingTemplate: async (to, template, _lang, params) => ({ id: await record(to, `[marketing template ${template}] ${params.join(" | ")}`) }),
    sendMedia: async (to, link, kind, caption) => ({ id: await record(to, `[${kind}] ${caption} ${link}`) }),
    downloadMedia: async () => {
      throw new Error("Mock provider has no remote media");
    },
    normalizeWebhook: normalizeMetaWebhook,
    healthCheck: async () => ({ ok: true, detail: "Mock provider — nothing is sent" }),
  };
}

/** One message of the chat history shared at coexistence onboarding (180 days, 1:1 chats only). */
export interface WhatsAppHistoryMessage {
  providerMessageId: string;
  customerE164: string;
  direction: "in" | "out";
  timestamp: string;
  text: string | null;
}
type HistoryPayload = {
  entry?: { changes?: { field?: string; value?: { history?: HistoryChunk[] } }[] }[];
};
type HistoryChunk = {
  metadata?: { phase?: number; chunk_order?: number; progress?: number };
  threads?: { id?: string; messages?: (MetaMsg & { from?: string })[] }[];
  errors?: { code?: number }[];
};

/** "history" webhooks → messages (threads without a phone number are skipped), progress, and refusal. */
export function normalizeMetaHistory(payload: unknown): { messages: WhatsAppHistoryMessage[]; progress: number | null; phase: number | null; declined: boolean } {
  const messages: WhatsAppHistoryMessage[] = [];
  let progress: number | null = null;
  let phase: number | null = null;
  let declined = false;
  const chunks: HistoryChunk[] = [];
  for (const entry of (payload as HistoryPayload)?.entry ?? [])
    for (const change of entry.changes ?? []) if (change.field === "history") chunks.push(...(change.value?.history ?? []));
  for (const chunk of chunks) {
    if (chunk.errors?.some((e) => e.code === 2593109)) declined = true;
    if (typeof chunk.metadata?.progress === "number") progress = Math.max(progress ?? 0, chunk.metadata.progress);
    if (typeof chunk.metadata?.phase === "number") phase = Math.max(phase ?? 0, chunk.metadata.phase);
    for (const thread of chunk.threads ?? []) {
      const customer = thread.id;
      if (!customer || !/^\+?\d{6,20}$/.test(customer)) continue;
      const customerE164 = customer.startsWith("+") ? customer : `+${customer}`;
      for (const m of thread.messages ?? []) {
        if (!m.id || !m.timestamp) continue;
        if (m.type !== "text" && m.type !== "image") continue; // placeholders, reactions, system events: skipped
        messages.push({
          providerMessageId: m.id,
          customerE164,
          direction: m.from && m.from.replace(/^\+/, "") === customer.replace(/^\+/, "") ? "in" : m.from ? "out" : "in",
          timestamp: new Date(Number(m.timestamp) * 1000).toISOString(),
          text: m.text?.body ?? m.image?.caption ?? (m.type === "image" ? "[image]" : null),
        });
      }
    }
  }
  return { messages, progress, phase, declined };
}

export interface WhatsAppContactSync {
  e164: string;
  name: string | null;
  action: "add" | "remove";
}
type StateSyncPayload = {
  entry?: { changes?: { field?: string; value?: { state_sync?: { type?: string; action?: string; contact?: { full_name?: string; first_name?: string; phone_number?: string } }[] } }[] }[];
};

/** "smb_app_state_sync" webhooks → the Business app's contacts (entries without a phone number are skipped). */
export function normalizeMetaContactSync(payload: unknown): WhatsAppContactSync[] {
  const out: WhatsAppContactSync[] = [];
  for (const entry of (payload as StateSyncPayload)?.entry ?? [])
    for (const change of entry.changes ?? []) {
      if (change.field !== "smb_app_state_sync") continue;
      for (const item of change.value?.state_sync ?? []) {
        const phone = item.contact?.phone_number;
        if (item.type !== "contact" || !phone || !/^\+?\d{6,20}$/.test(phone)) continue;
        if (item.action !== "add" && item.action !== "remove") continue;
        const name = (item.contact?.full_name || item.contact?.first_name || "").trim().slice(0, 120);
        out.push({ e164: phone.startsWith("+") ? phone : `+${phone}`, name: name || null, action: item.action });
      }
    }
  return out;
}
