import { describe, expect, it, vi } from "vitest";
import { applyStatuses, handleInbound, sendOwnerMessage, setConversationMode } from "@/lib/services/conversations";
import { mockWhatsAppProvider, type WhatsAppInbound } from "@/lib/providers/whatsapp";
import { freshStore, NOW } from "./helpers";

const LEA = "+15875550103";
const inbound = (over: Partial<WhatsAppInbound> = {}): WhatsAppInbound => ({ providerMessageId: `wamid.${Math.random()}`, fromE164: LEA, timestamp: NOW.toISOString(), type: "text", text: "Do you have cupcakes?", mediaId: null, isEcho: false, ...over });
function setup() {
  const store = freshStore();
  void store.tx((s) => void (s.settings.whatsappAutoReplyEnabled = true)); // seed ships with the master switch OFF
  const sent: { to: string; body: string }[] = [];
  const provider = mockWhatsAppProvider(async (to, body) => (sent.push({ to, body }), `wamid.out.${sent.length}`));
  const reply = vi.fn(async () => "Cupcakes are $36 a dozen.");
  return { store, sent, provider, reply };
}

describe("WhatsApp conversations: automation and human takeover", () => {
  it("seed default: master switch off, so nothing is auto-sent", async () => {
    const store = freshStore();
    const provider = mockWhatsAppProvider(async () => "x");
    const reply = vi.fn(async () => "hi");
    expect((await handleInbound(store, inbound(), { provider, reply }, NOW)).replied).toBe(false);
    expect(reply).not.toHaveBeenCalled();
  });
  it("auto mode: replies inside the window and records the message", async () => {
    const { store, provider, reply, sent } = setup();
    const r = await handleInbound(store, inbound(), { provider, reply }, NOW);
    expect(r.replied).toBe(true);
    expect(sent).toHaveLength(1);
    expect(store.read((s) => s.messages.filter((m) => m.conversationId === "cnv_lea" && m.origin === "assistant")).length).toBe(2);
  });
  it("duplicate delivery of the same provider message is processed once", async () => {
    const { store, provider, reply } = setup();
    const msg = inbound({ providerMessageId: "wamid.same" });
    await handleInbound(store, msg, { provider, reply }, NOW);
    const second = await handleInbound(store, msg, { provider, reply }, NOW);
    expect(second.duplicate).toBe(true);
    expect(reply).toHaveBeenCalledTimes(1);
  });
  it("owner echo from the WhatsApp Business app switches to human mode and the assistant stays silent", async () => {
    const { store, provider, reply, sent } = setup();
    await handleInbound(store, inbound({ isEcho: true, text: "I'll handle this one personally" }), { provider, reply }, NOW);
    const conv = store.read((s) => s.conversations.find((c) => c.id === "cnv_lea")!);
    expect(conv.mode).toBe("human");
    const r = await handleInbound(store, inbound(), { provider, reply }, NOW);
    expect(r.replied).toBe(false);
    expect(reply).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });
  it("echo of our own send is ignored (no false takeover)", async () => {
    const { store, provider, reply } = setup();
    await handleInbound(store, inbound({ isEcho: true, providerMessageId: "wamid.demo4" }), { provider, reply }, NOW);
    expect(store.read((s) => s.conversations.find((c) => c.id === "cnv_lea")!.mode)).toBe("auto");
  });
  it("owner takeover during generation blocks the send", async () => {
    const { store, provider, sent } = setup();
    const reply = vi.fn(async () => {
      await setConversationMode(store, "cnv_lea", "human", "owner");
      return "late reply";
    });
    const r = await handleInbound(store, inbound(), { provider, reply }, NOW);
    expect(r.replied).toBe(false);
    expect(sent).toHaveLength(0);
  });
  it("escalation sends only the hand-over sentence, then pauses automation", async () => {
    const { store, provider, sent } = setup();
    const reply = vi.fn(async ({ onHumanReview }: { onHumanReview: (r: string) => Promise<void> }) => {
      await onHumanReview("refund request");
      return "I've passed this to our team.";
    });
    const r = await handleInbound(store, inbound({ text: "I want a refund" }), { provider, reply }, NOW);
    expect(r.replied).toBe(true);
    expect(sent).toHaveLength(1);
    expect(store.read((s) => s.conversations.find((c) => c.id === "cnv_lea")!.mode)).toBe("human");
  });
  it("assistant failure escalates instead of sending", async () => {
    const { store, provider, sent } = setup();
    const r = await handleInbound(store, inbound(), { provider, reply: async () => { throw new Error("model down"); } }, NOW);
    expect(r.replied).toBe(false);
    expect(sent).toHaveLength(0);
    expect(store.read((s) => s.conversations.find((c) => c.id === "cnv_lea")!.takeoverReason)).toMatch(/assistant error/);
  });
  it("kill switch and disabled assistant stop replies", async () => {
    const { store, provider, reply } = setup();
    await store.tx((s) => void (s.settings.whatsappAutoReplyEnabled = false));
    expect((await handleInbound(store, inbound(), { provider, reply }, NOW)).replied).toBe(false);
    await store.tx((s) => { s.settings.whatsappAutoReplyEnabled = true; s.settings.ai.enabled = false; });
    expect((await handleInbound(store, inbound(), { provider, reply }, NOW)).replied).toBe(false);
    expect(reply).not.toHaveBeenCalled();
  });
  it("STOP revokes WhatsApp consent and is not answered by the assistant", async () => {
    const { store, provider, reply } = setup();
    await handleInbound(store, inbound({ text: "STOP" }), { provider, reply }, NOW);
    expect(reply).not.toHaveBeenCalled();
    expect(store.read((s) => s.suppressions.some((x) => x.contactId === "con_lea" && x.channel === "whatsapp"))).toBe(true);
  });
  it("daily reply cap is enforced", async () => {
    const { store, provider, reply } = setup();
    await store.tx((s) => void (s.settings.ai.maxRepliesPerConversationPerDay = 1));
    // fixture already has one assistant reply today
    expect((await handleInbound(store, inbound(), { provider, reply }, NOW)).replied).toBe(false);
  });
  it("owner message outside the 24h window uses the approved template and marks human mode", async () => {
    const { store, provider, sent } = setup();
    const later = new Date(NOW.getTime() + 2 * 86_400_000);
    const r = await sendOwnerMessage(store, provider, "cnv_lea", "Your cupcakes are ready", "owner", later);
    expect(r.usedTemplate).toBe(true);
    expect(sent[0].body).toMatch(/template/);
    expect(store.read((s) => s.conversations.find((c) => c.id === "cnv_lea")!.mode)).toBe("human");
  });
  it("delivery statuses only move forward", async () => {
    const { store } = setup();
    await applyStatuses(store, [{ providerMessageId: "wamid.demo4", status: "read", at: NOW.toISOString() } as never]);
    await applyStatuses(store, [{ providerMessageId: "wamid.demo4", status: "sent", at: NOW.toISOString() } as never]);
    expect(store.read((s) => s.messages.find((m) => m.providerMessageId === "wamid.demo4")!.status)).toBe("read");
  });
});
