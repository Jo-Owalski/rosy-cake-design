import { randomBytes } from "node:crypto";
import type { DataStore as Store } from "@/lib/db/store";
import type { DbState, SyncRequest, WhatsAppConnection } from "@/lib/db/types";
import type { MetaOnboardingApi } from "@/lib/providers/whatsapp-onboarding";
import type { WhatsAppContactSync, WhatsAppHistoryMessage } from "@/lib/providers/whatsapp";
import { audit, DomainError, newId } from "./common";
import { readCredential, setCredential } from "./credentials";
import { whatsappContact } from "./conversations";

/** What the browser reports after Meta's Embedded Signup popup (untrusted: validated here). */
export interface SignupResult {
  code: string;
  wabaId: string;
  phoneNumberId: string | null;
  /** FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING = the number stays in the WhatsApp Business app. */
  coexistence: boolean;
}

export function parseSignupResult(input: { code?: unknown; wabaId?: unknown; phoneNumberId?: unknown; event?: unknown }): SignupResult {
  const code = typeof input.code === "string" ? input.code.trim() : "";
  const wabaId = typeof input.wabaId === "string" ? input.wabaId.trim() : "";
  const phone = typeof input.phoneNumberId === "string" ? input.phoneNumberId.trim() : "";
  if (!/^[\w.-]{10,2048}$/.test(code)) throw new DomainError("Meta did not return a sign-up code. Please try again and click Finish at the end.");
  if (!/^\d{6,30}$/.test(wabaId)) throw new DomainError("Meta did not return the WhatsApp account. Please try again.");
  if (phone && !/^\d{6,30}$/.test(phone)) throw new DomainError("Meta returned an invalid phone number id.");
  return { code, wabaId, phoneNumberId: phone || null, coexistence: input.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" };
}

/** The webhook address Meta must use for this business (override): never the other app's default callback. */
export function webhookCallbackUrl(appUrl: string) {
  const url = new URL("/api/webhooks/meta", appUrl);
  if (url.protocol !== "https:" || /^(localhost|127\.|\[::1\])/.test(url.hostname)) throw new DomainError("WhatsApp can only be connected on the live site (https), not on a local copy.");
  if (url.toString().length > 200) throw new DomainError("The site address is too long for Meta's webhook setting.");
  return url.toString();
}

/**
 * Completes Meta Embedded Signup for this business:
 * code → business token; phone number; subscribe the app to the WABA with our callback (override);
 * store token/WABA/phone (token encrypted); coexistence → contact sync, then history sync (once each).
 * The phone number is NOT registered: a coexistence number already is (Meta docs).
 */
export async function connectWhatsApp(
  store: Store,
  api: MetaOnboardingApi,
  input: SignupResult,
  ctx: { appUrl: string; master: string; actor: string },
  now = new Date(),
) {
  const callbackUrl = webhookCallbackUrl(ctx.appUrl);
  // The verify token must be saved before subscribing: Meta checks the override callback with it.
  let verifyToken = store.read((s) => readCredential(s, "META_VERIFY_TOKEN", ctx.master));
  if (!verifyToken) {
    const fresh = randomBytes(24).toString("base64url");
    await store.tx((s) => setCredential(s, "meta", "META_VERIFY_TOKEN", fresh, ctx.master, ctx.actor));
    verifyToken = fresh;
  }

  const token = await api.exchangeCode(input.code);
  const numbers = await api.phoneNumbers(token, input.wabaId);
  const phone = input.phoneNumberId ? numbers.find((n) => n.id === input.phoneNumberId) ?? { id: input.phoneNumberId, displayPhoneNumber: "" } : numbers[0];
  if (!phone) throw new DomainError("This WhatsApp account has no phone number yet.");
  if (!input.phoneNumberId && numbers.length > 1) throw new DomainError("This WhatsApp account has several numbers. Connect again and pick the bakery's number.");
  await api.subscribeWaba(token, input.wabaId, callbackUrl, verifyToken);

  const connection: WhatsAppConnection = {
    connectedAt: now.toISOString(),
    wabaId: input.wabaId,
    phoneNumberId: phone.id,
    displayPhoneNumber: phone.displayPhoneNumber || null,
    coexistence: input.coexistence,
    contactSync: null,
    historySync: null,
    history: null,
    contactsImported: 0,
  };
  await store.tx((s) => {
    setCredential(s, "meta", "META_ACCESS_TOKEN", token, ctx.master, ctx.actor);
    setCredential(s, "meta", "META_WABA_ID", input.wabaId, ctx.master, ctx.actor);
    setCredential(s, "meta", "META_PHONE_NUMBER_ID", phone.id, ctx.master, ctx.actor);
    s.settings.whatsappConnection = connection;
    audit(s, ctx.actor, "whatsapp.connect", input.wabaId, { phoneNumberId: phone.id, coexistence: input.coexistence });
  });

  if (input.coexistence) await requestCoexistenceSync(store, api, token, ctx.actor, now);
  return store.read((s) => s.settings.whatsappConnection ?? connection);
}

/** Meta allows each sync once, within 24 h of onboarding. Re-asks only the ones that have no request id yet. */
export async function requestCoexistenceSync(store: Store, api: MetaOnboardingApi, token: string, actor: string, now = new Date()) {
  const conn = store.read((s) => s.settings.whatsappConnection ?? null);
  if (!conn?.coexistence) throw new DomainError("Only a number kept in the WhatsApp Business app (coexistence) has contacts and history to import.");
  if (now.getTime() - Date.parse(conn.connectedAt) > 24 * 60 * 60 * 1000) throw new DomainError("Meta only allows the import within 24 hours of connecting. Disconnect and connect again to retry.");
  const ask = async (type: "smb_app_state_sync" | "history", previous: SyncRequest | null): Promise<SyncRequest> => {
    if (previous?.requestId) return previous;
    try {
      return { requestedAt: now.toISOString(), requestId: (await api.requestSync(token, conn.phoneNumberId, type)) || null, error: null };
    } catch (e) {
      return { requestedAt: now.toISOString(), requestId: null, error: e instanceof Error ? e.message.slice(0, 240) : "failed" };
    }
  };
  // Contacts first, then history (Meta's documented order).
  const contactSync = await ask("smb_app_state_sync", conn.contactSync);
  const historySync = await ask("history", conn.historySync);
  await store.tx((s) => {
    if (!s.settings.whatsappConnection) return;
    s.settings.whatsappConnection.contactSync = contactSync;
    s.settings.whatsappConnection.historySync = historySync;
    audit(s, actor, "whatsapp.sync_requested", conn.phoneNumberId, { contacts: Boolean(contactSync.requestId), history: Boolean(historySync.requestId) });
  });
  return { contactSync, historySync };
}

/**
 * Imports shared chat history. Idempotent on the provider message id. Never replies, never changes
 * the conversation mode, consent or the 24 h service window (messages sent through the app before
 * onboarding do not open a Cloud API window).
 */
export function importHistory(s: DbState, messages: WhatsAppHistoryMessage[], info: { progress: number | null; phase: number | null; declined: boolean }, now = new Date()) {
  const known = new Set(s.messages.map((m) => m.providerMessageId).filter(Boolean));
  let imported = 0;
  for (const m of messages) {
    if (known.has(m.providerMessageId)) continue;
    known.add(m.providerMessageId);
    const contact = whatsappContact(s, m.customerE164, now);
    let conv = s.conversations.find((c) => c.contactId === contact.id);
    if (!conv) {
      conv = { id: newId("cnv"), contactId: contact.id, provider: "meta", mode: "auto", takeoverReason: null, lastInboundAt: null, updatedAt: m.timestamp };
      s.conversations.push(conv);
    } else if (m.timestamp > conv.updatedAt) conv.updatedAt = m.timestamp;
    s.messages.push({
      id: newId("msg"),
      conversationId: conv.id,
      direction: m.direction,
      origin: m.direction === "in" ? "customer" : "owner_app",
      providerMessageId: m.providerMessageId,
      status: m.direction === "in" ? "received" : "sent",
      body: m.text ?? "",
      mediaKeys: [],
      createdAt: m.timestamp,
    });
    imported++;
  }
  const conn = s.settings.whatsappConnection;
  if (conn) {
    const prev = conn.history;
    conn.history = {
      progress: Math.max(prev?.progress ?? 0, info.progress ?? 0),
      phase: Math.max(prev?.phase ?? 0, info.phase ?? 0),
      imported: (prev?.imported ?? 0) + imported,
      declined: Boolean(prev?.declined || info.declined),
      updatedAt: now.toISOString(),
    };
  }
  return imported;
}

/**
 * Business app contacts: "add" creates the contact or fills a missing name; "remove" changes nothing
 * (the app's address book is not our customer record). Never grants marketing consent.
 */
export function importContacts(s: DbState, items: WhatsAppContactSync[], now = new Date()) {
  let added = 0;
  for (const item of items) {
    if (item.action !== "add") continue;
    const existed = s.contacts.some((c) => c.whatsappE164 === item.e164 || c.phoneE164 === item.e164);
    const contact = whatsappContact(s, item.e164, now);
    if (item.name && (!existed || contact.name === "WhatsApp contact")) contact.name = item.name;
    if (!existed) added++;
  }
  if (s.settings.whatsappConnection) s.settings.whatsappConnection.contactsImported += added;
  return added;
}
