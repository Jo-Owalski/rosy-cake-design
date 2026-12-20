import "server-only";
import { normalizeMetaWebhook, type WhatsAppProvider } from "./whatsapp";

/**
 * Meta WhatsApp Cloud API adapter (direct HTTPS, no SDK).
 * NOT tested against a real WhatsApp Business account. Graph API version and the
 * marketing endpoint must be re-verified against Meta's docs before launch (TASKS.md).
 */
export function metaWhatsAppProvider(cfg: { accessToken: string; phoneNumberId: string; graphVersion: string }): WhatsAppProvider {
  const base = `https://graph.facebook.com/${cfg.graphVersion}`;
  async function call(path: string, body: unknown) {
    const res = await fetch(`${base}/${cfg.phoneNumberId}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
    if (!res.ok || !json.messages?.[0]?.id) {
      // Ambiguous results are surfaced, never retried blindly (WORKFLOWS.md).
      throw new Error(`Meta API error ${res.status}${json.error?.code ? ` (${json.error.code})` : ""}`);
    }
    return { id: json.messages[0].id };
  }
  const template = (to: string, name: string, lang: string, params: string[]) => ({
    messaging_product: "whatsapp",
    to: to.replace(/^\+/, ""),
    type: "template",
    template: { name, language: { code: lang }, components: params.length ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] : [] },
  });
  return {
    name: "meta",
    capabilities: { templates: true, media: true, echoes: true },
    sendText: (to, body) => call("messages", { messaging_product: "whatsapp", to: to.replace(/^\+/, ""), type: "text", text: { body, preview_url: false } }),
    sendTemplate: (to, name, lang, params) => call("messages", template(to, name, lang, params)),
    sendMarketingTemplate: (to, name, lang, params) => call("marketing_messages", template(to, name, lang, params)),
    sendMedia: (to, link, kind, caption, filename) =>
      call("messages", { messaging_product: "whatsapp", to: to.replace(/^\+/, ""), type: kind, [kind]: { link, caption, ...(filename ? { filename } : {}) } }),
    async downloadMedia(mediaId) {
      const meta = await fetch(`${base}/${mediaId}`, { headers: { Authorization: `Bearer ${cfg.accessToken}` }, signal: AbortSignal.timeout(15_000) });
      const { url, mime_type } = (await meta.json()) as { url: string; mime_type: string };
      if (!url?.startsWith("https://")) throw new Error("Unexpected media URL");
      const file = await fetch(url, { headers: { Authorization: `Bearer ${cfg.accessToken}` }, signal: AbortSignal.timeout(30_000) });
      return { bytes: new Uint8Array(await file.arrayBuffer()), contentType: mime_type };
    },
    normalizeWebhook: normalizeMetaWebhook,
    async healthCheck() {
      // Read-only: fetch the phone number's display info.
      const res = await fetch(`${base}/${cfg.phoneNumberId}?fields=display_phone_number,verified_name`, { headers: { Authorization: `Bearer ${cfg.accessToken}` }, signal: AbortSignal.timeout(10_000) });
      return { ok: res.ok, detail: res.ok ? "Phone number reachable" : `HTTP ${res.status}` };
    },
  };
}
