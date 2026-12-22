import { describe, expect, it, vi } from "vitest";
import { normalizeMetaContactSync, normalizeMetaHistory, normalizeMetaWebhook } from "@/lib/providers/whatsapp";
import type { MetaOnboardingApi } from "@/lib/providers/whatsapp-onboarding";
import { connectWhatsApp, importContacts, importHistory, parseSignupResult, requestCoexistenceSync, webhookCallbackUrl } from "@/lib/services/whatsapp-connection";
import { readCredential } from "@/lib/services/credentials";
import { isMetaOrigin, readSessionMessage } from "@/components/admin/whatsapp-connect";
import { freshStore, NOW } from "./helpers";

const MASTER = "a".repeat(64);
const BUSINESS = "15875550000";
const env = (field: string, value: unknown) => ({ object: "whatsapp_business_account", entry: [{ id: "1234567890", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { display_phone_number: BUSINESS, phone_number_id: "111111111" }, ...(value as object) } }] }] });

describe("coexistence webhooks", () => {
  it("echo: the customer is the recipient; edits, deletions and username-only chats are skipped", () => {
    const msgs = normalizeMetaWebhook(env("smb_message_echoes", { message_echoes: [
      { from: BUSINESS, to: "15875550199", id: "wamid.e1", timestamp: "1739321024", type: "text", text: { body: "Yes, ready Friday" } },
      { from: BUSINESS, to: "15875550199", id: "wamid.e2", timestamp: "1739321025", type: "edit", edit: { original_message_id: "wamid.e1" } },
      { from: BUSINESS, to_user_id: "US.1", id: "wamid.e3", timestamp: "1739321026", type: "text", text: { body: "hi" } },
    ] }));
    expect(msgs).toEqual([expect.objectContaining({ providerMessageId: "wamid.e1", fromE164: "+15875550199", isEcho: true, text: "Yes, ready Friday" })]);
  });

  it("history: direction from the thread, progress, placeholders skipped, refusal detected", () => {
    const h = normalizeMetaHistory(env("history", { history: [{ metadata: { phase: 1, chunk_order: 2, progress: 55 }, threads: [{ id: "15875550199", messages: [
      { from: "15875550199", id: "wamid.h1", timestamp: "1739230955", type: "text", text: { body: "Hello, a cake for Saturday?" }, history_context: { status: "READ" } },
      { from: BUSINESS, id: "wamid.h2", timestamp: "1739230999", type: "text", text: { body: "Sure!" } },
      { from: "15875550199", id: "wamid.h3", timestamp: "1739231000", type: "media_placeholder" },
    ] }, { messages: [{ id: "wamid.h4", timestamp: "1", type: "text", text: { body: "no phone" } }] }] }] }));
    expect(h.messages.map((m) => [m.providerMessageId, m.direction, m.customerE164])).toEqual([["wamid.h1", "in", "+15875550199"], ["wamid.h2", "out", "+15875550199"]]);
    expect(h).toMatchObject({ progress: 55, phase: 1, declined: false });
    expect(normalizeMetaHistory(env("history", { history: [{ errors: [{ code: 2593109 }] }] })).declined).toBe(true);
  });

  it("contacts: add/remove with phone numbers only", () => {
    const c = normalizeMetaContactSync(env("smb_app_state_sync", { state_sync: [
      { type: "contact", contact: { full_name: "Pablo Morales", first_name: "Pablo", phone_number: "16505551234" }, action: "add", metadata: { timestamp: "1739321024" } },
      { type: "contact", contact: { user_id: "US.2" }, action: "add" },
      { type: "contact", contact: { phone_number: "16505559999" }, action: "remove" },
    ] }));
    expect(c).toEqual([{ e164: "+16505551234", name: "Pablo Morales", action: "add" }, { e164: "+16505559999", name: null, action: "remove" }]);
  });
});

describe("importing coexistence data", () => {
  it("history import is idempotent, never replies, never changes mode, consent or the service window", async () => {
    const store = freshStore();
    await store.tx((s) => void (s.settings.whatsappConnection = { connectedAt: NOW.toISOString(), wabaId: "1", phoneNumberId: "2", displayPhoneNumber: null, coexistence: true, contactSync: null, historySync: null, history: null, contactsImported: 0 }));
    const msgs = normalizeMetaHistory(env("history", { history: [{ metadata: { phase: 0, progress: 100 }, threads: [{ id: "15875550199", messages: [
      { from: "15875550199", id: "wamid.h1", timestamp: "1739230955", type: "text", text: { body: "Hello" } },
      { from: BUSINESS, id: "wamid.h2", timestamp: "1739230999", type: "text", text: { body: "Hi!" } },
    ] }] }] }));
    const consentBefore = store.read((s) => s.consentEvents.length);
    expect(await store.tx((s) => importHistory(s, msgs.messages, msgs, NOW))).toBe(2);
    expect(await store.tx((s) => importHistory(s, msgs.messages, msgs, NOW))).toBe(0);
    store.read((s) => {
      const contact = s.contacts.find((c) => c.whatsappE164 === "+15875550199")!;
      const conv = s.conversations.find((c) => c.contactId === contact.id)!;
      expect(conv).toMatchObject({ mode: "auto", lastInboundAt: null });
      expect(s.messages.filter((m) => m.conversationId === conv.id).map((m) => m.origin)).toEqual(["customer", "owner_app"]);
      expect(s.consentEvents.length).toBe(consentBefore);
      expect(s.settings.whatsappConnection!.history).toMatchObject({ progress: 100, imported: 2, declined: false });
    });
  });

  it("contacts: add creates or names, remove keeps our record, no consent", async () => {
    const store = freshStore();
    const before = store.read((s) => ({ contacts: s.contacts.length, consent: s.consentEvents.length }));
    const added = await store.tx((s) => importContacts(s, [{ e164: "+16505551234", name: "Pablo", action: "add" }, { e164: "+16505551234", name: null, action: "remove" }], NOW));
    expect(added).toBe(1);
    store.read((s) => {
      expect(s.contacts.length).toBe(before.contacts + 1);
      expect(s.contacts.find((c) => c.whatsappE164 === "+16505551234")!.name).toBe("Pablo");
      expect(s.consentEvents.length).toBe(before.consent);
    });
  });
});

function fakeApi(over: Partial<MetaOnboardingApi> = {}) {
  const calls: string[] = [];
  const api: MetaOnboardingApi = {
    exchangeCode: vi.fn(async () => (calls.push("exchange"), "BUSINESS_TOKEN_123")),
    phoneNumbers: vi.fn(async () => (calls.push("numbers"), [{ id: "222222222", displayPhoneNumber: "+1 587-555-0000" }])),
    subscribeWaba: vi.fn(async () => void calls.push("subscribe")),
    phoneStatus: vi.fn(async () => ({ isOnBizApp: true, platformType: "CLOUD_API" })),
    requestSync: vi.fn(async (_t: string, _p: string, type: string) => (calls.push(`sync:${type}`), `req_${type}`)),
    ...over,
  };
  return { api, calls };
}

describe("Connect WhatsApp (Embedded Signup follow-up)", () => {
  const ctx = { appUrl: "https://www.rosycake.com", master: MASTER, actor: "owner@test" };
  const signup = parseSignupResult({ code: "AQD_one_time_code_123", wabaId: "1234567890", phoneNumberId: "222222222", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" });

  it("exchanges, subscribes with our own callback (override), stores encrypted, then syncs contacts before history; never registers", async () => {
    const store = freshStore();
    const { api, calls } = fakeApi({
      subscribeWaba: vi.fn(async (_t, _w, url, verify) => {
        calls.push("subscribe");
        expect(url).toBe("https://www.rosycake.com/api/webhooks/meta");
        // Meta checks the override with the verify token, so it must already be saved.
        expect(store.read((s) => readCredential(s, "META_VERIFY_TOKEN", MASTER))).toBe(verify);
      }),
    });
    const conn = await connectWhatsApp(store, api, signup, ctx, NOW);
    expect(calls).toEqual(["exchange", "numbers", "subscribe", "sync:smb_app_state_sync", "sync:history"]);
    expect(conn).toMatchObject({ coexistence: true, phoneNumberId: "222222222", contactSync: { requestId: "req_smb_app_state_sync" }, historySync: { requestId: "req_history" } });
    store.read((s) => {
      expect(readCredential(s, "META_ACCESS_TOKEN", MASTER)).toBe("BUSINESS_TOKEN_123");
      const stored = s.credentials.find((c) => c.name === "META_ACCESS_TOKEN")!;
      expect(stored.ciphertext).not.toContain("BUSINESS_TOKEN_123");
      expect(JSON.stringify(s.audit)).not.toContain("BUSINESS_TOKEN_123");
      expect(JSON.stringify(s.settings)).not.toContain("BUSINESS_TOKEN_123");
    });
  });

  it("a Cloud-API-only number is not synced; a failed sync can be retried within 24 h only", async () => {
    const store = freshStore();
    const { api } = fakeApi();
    await connectWhatsApp(store, api, { ...signup, coexistence: false }, ctx, NOW);
    expect(api.requestSync).not.toHaveBeenCalled();

    const store2 = freshStore();
    const failing = fakeApi({ requestSync: vi.fn(async () => { throw new Error("Meta history sync failed (400)"); }) });
    const conn = await connectWhatsApp(store2, failing.api, signup, ctx, NOW);
    expect(conn.historySync).toMatchObject({ requestId: null, error: expect.stringContaining("400") });
    const ok = fakeApi();
    const retried = await requestCoexistenceSync(store2, ok.api, "tok", "owner", new Date(NOW.getTime() + 60_000));
    expect(retried.historySync.requestId).toBe("req_history");
    await expect(requestCoexistenceSync(store2, ok.api, "tok", "owner", new Date(NOW.getTime() + 25 * 3600_000))).rejects.toThrow(/24 hours/);
  });

  it("refuses local copies and bad popup data", () => {
    expect(() => webhookCallbackUrl("http://localhost:3000")).toThrow(/live site/);
    expect(() => parseSignupResult({ code: "", wabaId: "1234567" })).toThrow(/code/);
    expect(() => parseSignupResult({ code: "AQD_one_time_code_123", wabaId: "abc" })).toThrow(/WhatsApp account/);
    expect(parseSignupResult({ code: "AQD_one_time_code_123", wabaId: "1234567", event: "FINISH" }).coexistence).toBe(false);
  });

  it("browser: only Meta's messages are read; v4 and v5 session shapes", () => {
    expect(isMetaOrigin("https://www.facebook.com")).toBe(true);
    expect(isMetaOrigin("https://evilfacebook.com")).toBe(false);
    expect(isMetaOrigin("http://www.facebook.com")).toBe(false);
    expect(readSessionMessage(JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { waba_id: "123456", phone_number_id: "654321" } }))).toEqual({ event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", wabaId: "123456", phoneNumberId: "654321" });
    expect(readSessionMessage({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { messaging_account_ids: ["777777"], phone_number_id: "1" } })).toMatchObject({ wabaId: "777777" });
    expect(readSessionMessage(JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { current_step: "x" } }))).toEqual({ cancelled: true });
    expect(readSessionMessage("not json")).toBeNull();
  });
});

describe("Meta onboarding calls (stubbed fetch)", async () => {
  const { metaOnboardingApi } = await import("@/lib/providers/whatsapp-onboarding");
  it("uses Meta's documented endpoints and bodies", async () => {
    const seen: { url: string; method: string; body?: string; auth?: string }[] = [];
    const fetcher = (async (url: string, init: RequestInit = {}) => {
      seen.push({ url, method: init.method ?? "GET", body: init.body as string | undefined, auth: (init.headers as Record<string, string> | undefined)?.Authorization });
      const body = url.includes("oauth/access_token") ? { access_token: "tok", token_type: "bearer" } : url.includes("smb_app_data") ? { messaging_product: "whatsapp", request_id: "r1" } : url.includes("phone_numbers") ? { data: [{ id: "2", display_phone_number: "1 587" }] } : { success: true };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;
    const api = metaOnboardingApi({ appId: "999", appSecret: "sec", graphVersion: "v26.0" }, fetcher);
    expect(await api.exchangeCode("code1")).toBe("tok");
    await api.subscribeWaba("tok", "123", "https://www.rosycake.com/api/webhooks/meta", "vt");
    expect(await api.requestSync("tok", "2", "history")).toBe("r1");
    expect(seen[0].url).toBe("https://graph.facebook.com/v26.0/oauth/access_token?client_id=999&client_secret=sec&code=code1");
    expect(seen[1]).toMatchObject({ url: "https://graph.facebook.com/v26.0/123/subscribed_apps", method: "POST", auth: "Bearer tok" });
    expect(JSON.parse(seen[1].body!)).toEqual({ override_callback_uri: "https://www.rosycake.com/api/webhooks/meta", verify_token: "vt" });
    expect(seen[2]).toMatchObject({ url: "https://graph.facebook.com/v26.0/2/smb_app_data", method: "POST" });
    expect(JSON.parse(seen[2].body!)).toEqual({ messaging_product: "whatsapp", sync_type: "history" });
    expect(seen.some((s) => s.url.includes("/register"))).toBe(false);
  });
  it("surfaces Meta errors without the secret", async () => {
    const fetcher = (async () => new Response(JSON.stringify({ error: { message: "Invalid verification code format.", code: 100 } }), { status: 400 })) as unknown as typeof fetch;
    const api = metaOnboardingApi({ appId: "999", appSecret: "topsecret", graphVersion: "v26.0" }, fetcher);
    const err = await api.exchangeCode("bad").catch((e: Error) => e.message);
    expect(err).toMatch(/token exchange failed \(400, code 100\)/);
    expect(err).not.toContain("topsecret");
  });
});
