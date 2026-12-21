import "server-only";
import { mapMetaTemplateStatus, normalizeMetaWebhook, type WhatsAppProvider, type WhatsAppTemplateManager } from "./whatsapp";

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
  const template = (to: string, name: string, lang: string, params: string[], buttonUrlSuffix?: string) => ({
    messaging_product: "whatsapp",
    to: to.replace(/^\+/, ""),
    type: "template",
    template: {
      name,
      language: { code: lang },
      components: [
        ...(params.length ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] : []),
        ...(buttonUrlSuffix ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: buttonUrlSuffix }] }] : []),
      ],
    },
  });
  return {
    name: "meta",
    capabilities: { templates: true, media: true, echoes: true },
    sendText: (to, body) => call("messages", { messaging_product: "whatsapp", to: to.replace(/^\+/, ""), type: "text", text: { body, preview_url: false } }),
    sendTemplate: (to, name, lang, params, suffix) => call("messages", template(to, name, lang, params, suffix)),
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

/**
 * Template management through the WhatsApp Business Account (WABA): create for review and read
 * the review status. NOT tested against Meta; only the mock is tested. Called only from an owner
 * click in the dashboard (server action, audited), never automatically.
 */
export function metaTemplateManager(cfg: { accessToken: string; wabaId: string; graphVersion: string }): WhatsAppTemplateManager {
  const url = `https://graph.facebook.com/${cfg.graphVersion}/${cfg.wabaId}/message_templates`;
  const auth = { Authorization: `Bearer ${cfg.accessToken}` };
  const fail = (res: Response, json: { error?: { message?: string; code?: number } }) =>
    new Error(`Meta template API error ${res.status}${json.error?.code ? ` (${json.error.code})` : ""}${json.error?.message ? `: ${json.error.message.slice(0, 200)}` : ""}`);
  return {
    name: "meta",
    async submitTemplate(t) {
      const res = await fetch(url, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: t.name,
          language: t.language,
          category: t.category,
          components: [
            { type: "BODY", text: t.bodyText, ...(t.examples.length ? { example: { body_text: [t.examples] } } : {}) },
            ...(t.button ? [{ type: "BUTTONS", buttons: [{ type: "URL", text: t.button.text, url: t.button.url, example: [t.button.example] }] }] : []),
          ],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; status?: string; error?: { message?: string; code?: number } };
      if (!res.ok || !json.id) throw fail(res, json);
      return { id: json.id, status: mapMetaTemplateStatus(json.status ?? "PENDING") };
    },
    async getTemplateStatus(name) {
      const q = new URLSearchParams({ name, fields: "name,language,status,category,rejected_reason,id" });
      const res = await fetch(`${url}?${q}`, { headers: auth, signal: AbortSignal.timeout(15_000) });
      const json = (await res.json().catch(() => ({}))) as { data?: { name: string; language: string; status: string; id: string; rejected_reason?: string }[]; error?: { message?: string; code?: number } };
      if (!res.ok) throw fail(res, json);
      return (json.data ?? []).filter((d) => d.name === name).map((d) => ({ language: d.language, status: mapMetaTemplateStatus(d.status), id: d.id, rejectedReason: d.rejected_reason && d.rejected_reason !== "NONE" ? d.rejected_reason : null }));
    },
  };
}
