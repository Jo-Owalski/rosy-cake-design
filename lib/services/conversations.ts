import type { DataStore as Store } from "@/lib/db/store";
import type { Contact, Conversation, DbState, Message } from "@/lib/db/types";
import { isStopMessage } from "@/lib/domain/consent";
import { localDate } from "@/lib/domain/dates";
import type { WhatsAppInbound, WhatsAppProvider, WhatsAppStatus } from "@/lib/providers/whatsapp";
import { detectLocale, whatsappTemplateLanguage } from "@/lib/i18n/messages";
import { audit, DomainError, newId } from "./common";
import { recordConsent } from "./contacts";

const WINDOW_MS = 24 * 60 * 60 * 1000;

function conversationFor(s: DbState, contactId: string, provider: Conversation["provider"], now: Date): Conversation {
  let c = s.conversations.find((x) => x.contactId === contactId);
  if (!c) {
    c = { id: newId("cnv"), contactId, provider, mode: "auto", takeoverReason: null, lastInboundAt: null, updatedAt: now.toISOString() };
    s.conversations.push(c);
  }
  return c;
}

/**
 * Inbound WhatsApp sender → contact: match the WhatsApp number first, then the contact phone
 * (and record it as their WhatsApp number), else create a WhatsApp contact.
 */
export function whatsappContact(s: DbState, fromE164: string, now: Date): Contact {
  const byWhatsapp = s.contacts.find((c) => c.whatsappE164 === fromE164);
  if (byWhatsapp) return byWhatsapp;
  const byPhone = s.contacts.find((c) => c.phoneE164 === fromE164);
  if (byPhone) {
    byPhone.whatsappE164 = fromE164;
    return byPhone;
  }
  const contact: Contact = { id: newId("con"), name: "WhatsApp contact", phoneE164: fromE164, whatsappE164: fromE164, email: null, tags: ["whatsapp"], createdAt: now.toISOString() };
  s.contacts.push(contact);
  return contact;
}

export function withinServiceWindow(c: Pick<Conversation, "lastInboundAt">, now = new Date()) {
  return !!c.lastInboundAt && now.getTime() - new Date(c.lastInboundAt).getTime() < WINDOW_MS;
}

export interface InboundDeps {
  provider: WhatsAppProvider;
  /** Returns the assistant's reply text (AI SDK); may call onHumanReview. */
  reply: (args: { conversationId: string; contactId: string; onHumanReview: (reason: string) => Promise<void> }) => Promise<string>;
  storeMedia?: (mediaId: string) => Promise<string | null>;
}

/**
 * Process one inbound WhatsApp event. Idempotent on the provider message id.
 * Owner echoes (messages typed in the WhatsApp Business app) pause automation;
 * an echo we cannot match to our own sends is treated as the owner (fails closed).
 */
export async function handleInbound(store: Store, msg: WhatsAppInbound, deps: InboundDeps, now = new Date()) {
  const step1 = await store.tx((s) => {
    const key = `meta-msg:${msg.providerMessageId}`;
    if (s.webhookEvents.some((e) => e.key === key)) return { duplicate: true as const };
    s.webhookEvents.push({ key, receivedAt: now.toISOString() });

    if (msg.isEcho) {
      const ours = s.messages.some((m) => m.providerMessageId === msg.providerMessageId && m.direction === "out");
      if (ours) return { duplicate: true as const }; // our own send echoed back
      // Echo recipient is the customer; owner typed in the Business app → human takeover.
      const contact = whatsappContact(s, msg.fromE164, now);
      const conv = conversationFor(s, contact.id, "meta", now);
      conv.mode = "human";
      conv.takeoverReason = "Owner replied from the WhatsApp Business app";
      conv.updatedAt = now.toISOString();
      s.messages.push({ id: newId("msg"), conversationId: conv.id, direction: "out", origin: "owner_app", providerMessageId: msg.providerMessageId, status: "sent", body: msg.text ?? "", mediaKeys: [], createdAt: msg.timestamp });
      audit(s, "whatsapp", "conversation.takeover", conv.id, { reason: "owner_echo" });
      return { duplicate: false as const, conversationId: conv.id, contactId: contact.id, respond: false };
    }

    const contact = whatsappContact(s, msg.fromE164, now);
    // Learn the language from the first clear message; never flip a saved preference automatically.
    if (!contact.preferredLocale && msg.text) {
      const detected = detectLocale(msg.text);
      if (detected) contact.preferredLocale = detected;
    }
    const conv = conversationFor(s, contact.id, "meta", now);
    conv.lastInboundAt = now.toISOString();
    conv.updatedAt = now.toISOString();
    const message: Message = { id: newId("msg"), conversationId: conv.id, direction: "in", origin: "customer", providerMessageId: msg.providerMessageId, status: "received", body: msg.text ?? "", mediaKeys: [], createdAt: msg.timestamp };
    s.messages.push(message);

    if (msg.text && isStopMessage(msg.text)) {
      recordConsent(s, contact.id, "whatsapp", false, "WhatsApp STOP keyword", msg.providerMessageId);
      return { duplicate: false as const, conversationId: conv.id, contactId: contact.id, respond: false, messageId: message.id, stop: true };
    }
    const today = localDate(now);
    const repliesToday = s.messages.filter((m) => m.conversationId === conv.id && m.origin === "assistant" && localDate(new Date(m.createdAt)) === today).length;
    const respond = s.settings.whatsappAutoReplyEnabled && s.settings.ai.enabled && conv.mode === "auto" && repliesToday < s.settings.ai.maxRepliesPerConversationPerDay;
    return { duplicate: false as const, conversationId: conv.id, contactId: contact.id, respond, messageId: message.id };
  });
  if (step1.duplicate) return { duplicate: true, replied: false };

  // Media: download to private storage and attach to the message (and latest open request).
  if (msg.mediaId && deps.storeMedia && "messageId" in step1) {
    const key = await deps.storeMedia(msg.mediaId).catch(() => null);
    if (key)
      await store.tx((s) => {
        s.messages.find((m) => m.id === step1.messageId)?.mediaKeys.push(key);
        const open = s.orders.filter((o) => o.contactId === step1.contactId && ["requested", "quoted"].includes(o.status)).at(-1);
        if (open) open.media.push({ id: newId("med"), storageKey: key, contentType: "image/jpeg", bytes: 0, source: "whatsapp" });
      });
  }
  if (!step1.respond) return { duplicate: false, replied: false };

  let escalatedHere = false;
  const onHumanReview = async (reason: string) => {
    escalatedHere = true;
    await store.tx((s) => {
      const c = s.conversations.find((x) => x.id === step1.conversationId)!;
      c.mode = "human";
      c.takeoverReason = `Assistant escalated: ${reason}`.slice(0, 300);
      audit(s, "assistant", "conversation.escalate", c.id, {});
    });
  };
  let text: string;
  try {
    text = await deps.reply({ conversationId: step1.conversationId, contactId: step1.contactId, onHumanReview });
  } catch {
    await onHumanReview("assistant error");
    return { duplicate: false, replied: false };
  }
  if (!text) return { duplicate: false, replied: false };

  // Re-check immediately before dispatch: owner may have taken over meanwhile, or the kill switch flipped.
  const still = store.read((s) => {
    const c = s.conversations.find((x) => x.id === step1.conversationId)!;
    const contact = s.contacts.find((x) => x.id === step1.contactId)!;
    return { ok: s.settings.whatsappAutoReplyEnabled && s.settings.ai.enabled && withinServiceWindow(c, now) && !!contact.whatsappE164, to: contact.whatsappE164 ?? "", humanOnly: c.mode === "human" };
  });
  // An escalation in this same turn still sends the assistant's hand-over sentence.
  if (!still.ok || (still.humanOnly && !escalatedHere)) return { duplicate: false, replied: false };
  const sent = await deps.provider.sendText(still.to, text);
  await store.tx((s) => {
    s.messages.push({ id: newId("msg"), conversationId: step1.conversationId, direction: "out", origin: "assistant", providerMessageId: sent.id, status: "sent", body: text, mediaKeys: [], createdAt: new Date().toISOString() });
  });
  return { duplicate: false, replied: true, escalated: still.humanOnly };
}

export async function applyStatuses(store: Store, statuses: WhatsAppStatus[]) {
  const rank = { queued: 0, received: 0, sent: 1, delivered: 2, read: 3, failed: 4 } as const;
  await store.tx((s) => {
    for (const st of statuses) {
      const m = s.messages.find((x) => x.providerMessageId === st.providerMessageId);
      if (m && rank[st.status] > rank[m.status]) m.status = st.status; // tolerate out-of-order delivery
      const r = s.campaignRecipients.find((x) => x.providerMessageId === st.providerMessageId);
      if (r && st.status === "failed") r.status = "failed";
    }
  });
}

export async function setConversationMode(store: Store, conversationId: string, mode: "auto" | "human", actor: string) {
  return store.tx((s) => {
    const c = s.conversations.find((x) => x.id === conversationId);
    if (!c) throw new DomainError("Conversation not found", "not_found");
    c.mode = mode;
    c.takeoverReason = mode === "human" ? `Taken over by ${actor}` : null;
    audit(s, actor, mode === "human" ? "conversation.takeover" : "conversation.resume", c.id, {});
  });
}

/** Owner reply from the dashboard. Free-form only inside the 24h window; otherwise a template is required. */
export async function sendOwnerMessage(store: Store, provider: WhatsAppProvider, conversationId: string, body: string, actor: string, now = new Date()) {
  const ctx = store.read((s) => {
    const c = s.conversations.find((x) => x.id === conversationId);
    if (!c) throw new DomainError("Conversation not found", "not_found");
    const contact = s.contacts.find((x) => x.id === c.contactId);
    return { c, to: contact?.whatsappE164, lang: whatsappTemplateLanguage[contact?.preferredLocale ?? "en"], templates: s.settings.whatsappTemplates };
  });
  if (!ctx.to) throw new DomainError("This contact has no WhatsApp number.");
  const text = body.trim().slice(0, 2000);
  if (!text) throw new DomainError("Write a message.");
  const inWindow = withinServiceWindow(ctx.c, now);
  const sent = inWindow ? await provider.sendText(ctx.to, text) : await provider.sendTemplate(ctx.to, ctx.templates.orderUpdate, ctx.lang, [text.slice(0, 900)]);
  await store.tx((s) => {
    s.messages.push({ id: newId("msg"), conversationId, direction: "out", origin: "owner_dashboard", providerMessageId: sent.id, status: "sent", body: inWindow ? text : `[template ${ctx.templates.orderUpdate}] ${text}`, mediaKeys: [], createdAt: now.toISOString() });
    const c = s.conversations.find((x) => x.id === conversationId)!;
    c.mode = "human"; // sending from the dashboard implies takeover
    c.takeoverReason ??= `Owner replied from dashboard (${actor})`;
  });
  return { usedTemplate: !inWindow };
}
