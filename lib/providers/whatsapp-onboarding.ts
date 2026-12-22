import "server-only";

/**
 * Meta Embedded Signup follow-up calls (Tech Provider flow, WhatsApp Business app coexistence).
 * Server-to-server only. Endpoints verified against Meta's docs on 2026-12-22:
 * embedded-signup/onboarding-customers-as-a-tech-provider, onboarding-business-app-users,
 * webhooks/override. NOT tested against Meta yet: only the stubbed fetch in tests.
 */
export interface MetaOnboardingApi {
  exchangeCode(code: string): Promise<string>;
  phoneNumbers(token: string, wabaId: string): Promise<{ id: string; displayPhoneNumber: string }[]>;
  /** Subscribes our app to the customer's WABA, sending its events to our own callback (override). */
  subscribeWaba(token: string, wabaId: string, callbackUrl: string, verifyToken: string): Promise<void>;
  phoneStatus(token: string, phoneNumberId: string): Promise<{ isOnBizApp: boolean; platformType: string | null }>;
  /** Coexistence: contacts ("smb_app_state_sync") or chat history ("history"); once each, within 24 h. */
  requestSync(token: string, phoneNumberId: string, type: "smb_app_state_sync" | "history"): Promise<string>;
}

type Fetch = typeof fetch;

export function metaOnboardingApi(cfg: { appId: string; appSecret: string; graphVersion: string }, fetcher: Fetch = fetch): MetaOnboardingApi {
  const base = `https://graph.facebook.com/${cfg.graphVersion}`;
  const fail = (what: string, res: Response, json: { error?: { message?: string; code?: number } }) =>
    new Error(`Meta ${what} failed (${res.status}${json.error?.code ? `, code ${json.error.code}` : ""})${json.error?.message ? `: ${json.error.message.slice(0, 200)}` : ""}`);
  async function call<T>(what: string, url: string, init: RequestInit = {}) {
    const res = await fetcher(url, { ...init, signal: AbortSignal.timeout(15_000) });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
    if (!res.ok || json.error) throw fail(what, res, json);
    return json;
  }
  const bearer = (token: string, json = false) => ({ Authorization: `Bearer ${token}`, ...(json ? { "Content-Type": "application/json" } : {}) });

  return {
    async exchangeCode(code) {
      // The secret travels in the query of a server-to-server request, as Meta documents; never logged.
      const q = new URLSearchParams({ client_id: cfg.appId, client_secret: cfg.appSecret, code });
      const json = await call<{ access_token?: string }>("token exchange", `${base}/oauth/access_token?${q}`);
      if (!json.access_token) throw new Error("Meta token exchange returned no token");
      return json.access_token;
    },
    async phoneNumbers(token, wabaId) {
      const json = await call<{ data?: { id: string; display_phone_number?: string }[] }>("phone number lookup", `${base}/${wabaId}/phone_numbers?fields=id,display_phone_number`, { headers: bearer(token) });
      return (json.data ?? []).map((p) => ({ id: p.id, displayPhoneNumber: p.display_phone_number ?? "" }));
    },
    async subscribeWaba(token, wabaId, callbackUrl, verifyToken) {
      await call("webhook subscription", `${base}/${wabaId}/subscribed_apps`, {
        method: "POST",
        headers: bearer(token, true),
        body: JSON.stringify({ override_callback_uri: callbackUrl, verify_token: verifyToken }),
      });
    },
    async phoneStatus(token, phoneNumberId) {
      const json = await call<{ is_on_biz_app?: boolean; platform_type?: string }>("phone status", `${base}/${phoneNumberId}?fields=is_on_biz_app,platform_type`, { headers: bearer(token) });
      return { isOnBizApp: Boolean(json.is_on_biz_app), platformType: json.platform_type ?? null };
    },
    async requestSync(token, phoneNumberId, type) {
      const json = await call<{ request_id?: string }>(type === "history" ? "history sync" : "contact sync", `${base}/${phoneNumberId}/smb_app_data`, {
        method: "POST",
        headers: bearer(token, true),
        body: JSON.stringify({ messaging_product: "whatsapp", sync_type: type }),
      });
      return json.request_id ?? "";
    },
  };
}
