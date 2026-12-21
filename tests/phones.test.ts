import { createMockRepos } from "@/lib/db/repos/mock";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatCanadianPhone, normalizeCanadianPhone, normalizePhone, phoneFormFields, phoneInput, refineWhatsapp, whatsappInput, whatsappLink } from "@/lib/domain/phone";
import { setContactNumbers, upsertContact } from "@/lib/services/contacts";
import { handleInbound, sendOwnerMessage } from "@/lib/services/conversations";
import { scheduleOrderReminders } from "@/lib/services/reminders";
import { audience } from "@/lib/services/campaigns";
import { addWhatsappNumbers } from "@/lib/db/store";
import { mockWhatsAppProvider, type WhatsAppInbound } from "@/lib/providers/whatsapp";
import type { DbState } from "@/lib/db/types";
import { freshStore, NOW } from "./helpers";

const schema = z.object({ name: z.string(), ...phoneFormFields }).superRefine(refineWhatsapp);
const issues = (data: Record<string, string>) => {
  const r = schema.safeParse(data);
  return r.success ? [] : r.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`);
};

describe("phone validation (forms: Canada +1 only)", () => {
  it("normalizePhone stays tolerant for inbound WhatsApp numbers", () => {
    expect(normalizePhone("+33 6 12 34 56 78")).toBe("+33612345678");
    expect(whatsappLink("+1 403 262 1234")).toBe("https://wa.me/14032621234");
  });

  it("accepts Calgary numbers in any format, 11 digits with a leading 1, and strips letters", () => {
    for (const v of ["403 262 1234", "(403) 262-1234", "4032621234", "1 403 262 1234", "+1 (403) 262-1234", "tel: 403-262-1234"]) expect(normalizeCanadianPhone(v)).toBe("+14032621234");
    expect(normalizeCanadianPhone("587 555 0103")).toBe("+15875550103");
    expect(formatCanadianPhone("+14032621234")).toBe("(403) 262-1234");
  });

  it("rejects US, international, too short and invalid exchanges", () => {
    for (const v of ["(212) 555-1234", "+44 20 7946 0958", "+33 6 12 34 56 78", "403 262 123", "403 000 0000", "", "abc"]) expect(normalizeCanadianPhone(v)).toBeNull();
  });

  it("requires a valid Canadian contact phone", () => {
    expect(issues({ name: "A", phone: "", whatsappSame: "on" })).toEqual(["phone: Enter a phone number."]);
    expect(issues({ name: "A", phone: "12", whatsappSame: "on" })).toEqual(["phone: Enter a valid Canadian phone number (10 digits)."]);
    expect(issues({ name: "A", phone: "(212) 555-1234", whatsappSame: "on" })).toEqual(["phone: Enter a valid Canadian phone number (10 digits)."]);
  });

  it("uses the phone as WhatsApp number when “same” is ticked (the default), in E.164", () => {
    const d = schema.parse({ name: "A", phone: "(403) 262-1234", whatsappSame: "on" });
    expect(whatsappInput(d)).toBe("+14032621234");
    expect(phoneInput(d.phone)).toBe("+14032621234");
  });

  it("requires and validates a separate Canadian WhatsApp number when “same” is unticked", () => {
    expect(issues({ name: "A", phone: "403 262 1234" })).toEqual(["whatsapp: Enter your WhatsApp number, or tick “My WhatsApp number is the same as my phone”."]);
    expect(issues({ name: "A", phone: "403 262 1234", whatsapp: "999" })).toEqual(["whatsapp: Enter a valid Canadian WhatsApp number (10 digits)."]);
    expect(issues({ name: "A", phone: "403 262 1234", whatsapp: "+33 6 12 34 56 78" })).toEqual(["whatsapp: Enter a valid Canadian WhatsApp number (10 digits)."]);
    const d = schema.parse({ name: "A", phone: "403 262 1234", whatsapp: "(587) 555-0103" });
    expect(whatsappInput(d)).toBe("+15875550103");
  });

  it("contact import marks non-Canadian numbers invalid with the reason", async () => {
    const { previewContactImport } = await import("@/lib/services/contacts");
    const rows = freshStore().read((st) => previewContactImport(st, "name,phone,email\nUS,(212) 555-1234,\nCA,(403) 262-9999,\n"));
    expect(rows.map((r) => [r.name, r.status, r.reason ?? ""])).toEqual([["US", "invalid", "Enter a Canadian phone number (10 digits)."], ["CA", "new", ""]]);
  });
});

describe("contact numbers", () => {
  it("stores both numbers, and updates the WhatsApp number only when the customer gives one", () => {
    const store = freshStore();
    store.tx((s) => {
      const c = upsertContact(s, { name: "Zoé", phone: "403 555 0199", whatsapp: "+33 6 12 34 56 78" });
      expect([c.phoneE164, c.whatsappE164]).toEqual(["+14035550199", "+33612345678"]);
      const again = upsertContact(s, { name: "Zoé", phone: "403 555 0199" });
      expect(again.id).toBe(c.id);
      expect(again.whatsappE164).toBe("+33612345678");
      const byWhatsapp = upsertContact(s, { name: "Zoé", phone: "587 555 0123", whatsapp: "+33612345678" });
      expect(byWhatsapp.id).toBe(c.id);
      expect(byWhatsapp.phoneE164).toBe("+14035550199"); // a number on file is never silently replaced
    });
  });

  it("refuses a WhatsApp number another contact already uses", async () => {
    const store = freshStore();
    await expect(setContactNumbers(createMockRepos(store).contacts, "con_ava", { phone: "403 555 0101", whatsapp: "+15875550103" }, "owner")).rejects.toThrow("Another contact already uses this WhatsApp number.");
  });

  it("backfills older demo data: WhatsApp number = phone only where missing", () => {
    const data = { contacts: [{ id: "a", phoneE164: "+14035550101" }, { id: "b", phoneE164: "+14035550102", whatsappE164: null }], settings: {} } as unknown as DbState;
    addWhatsappNumbers(data);
    expect(data.contacts.map((c) => c.whatsappE164)).toEqual(["+14035550101", null]);
  });
});

describe("WhatsApp routing uses the WhatsApp number only", () => {
  const inbound = (from: string): WhatsAppInbound => ({ providerMessageId: `wamid.${Math.random()}`, fromE164: from, timestamp: NOW.toISOString(), type: "text", text: "Bonjour, merci", mediaId: null, isEcho: false });

  it("inbound messages match the WhatsApp number first, then the phone (and record it)", async () => {
    const store = freshStore();
    await store.tx((s) => { const c = s.contacts.find((x) => x.id === "con_ava")!; c.whatsappE164 = "+33612345678"; });
    const provider = mockWhatsAppProvider(async () => "wamid.out");
    await handleInbound(store, inbound("+33612345678"), { provider, reply: async () => "" }, NOW);
    expect(store.read((s) => s.conversations.some((c) => c.contactId === "con_ava"))).toBe(true);
    expect(store.read((s) => s.contacts.length)).toBe(3);
    await store.tx((s) => { s.contacts.find((x) => x.id === "con_noah")!.whatsappE164 = null; });
    await handleInbound(store, inbound("+14035550102"), { provider, reply: async () => "" }, NOW);
    expect(store.read((s) => s.contacts.find((x) => x.id === "con_noah")!.whatsappE164)).toBe("+14035550102");
    expect(store.read((s) => s.contacts.length)).toBe(3);
  });

  it("owner replies go to the WhatsApp number, not the contact phone", async () => {
    const store = freshStore();
    await store.tx((s) => { s.contacts.find((x) => x.id === "con_lea")!.whatsappE164 = "+33612345678"; });
    const sent: string[] = [];
    const provider = mockWhatsAppProvider(async (to) => (sent.push(to), "wamid.1"));
    await sendOwnerMessage(store, { ...provider, sendTemplate: async (to) => (sent.push(to), { id: "wamid.t" }) }, "cnv_lea", "Votre gâteau est prêt.", "owner", NOW);
    expect(sent).toEqual(["+33612345678"]);
  });

  it("reminders use WhatsApp only with a WhatsApp number, else fall back to email", () => {
    const store = freshStore();
    store.tx((s) => {
      s.settings.reminderChannels = ["whatsapp"];
      s.reminderJobs = [];
      const order = s.orders.find((o) => o.id === "ord_demo_1")!;
      scheduleOrderReminders(s, order, NOW);
      expect(new Set(s.reminderJobs.map((j) => j.channel))).toEqual(new Set(["whatsapp"]));
      s.reminderJobs = [];
      s.contacts.find((c) => c.id === "con_ava")!.whatsappE164 = null;
      scheduleOrderReminders(s, order, NOW);
      expect(s.reminderJobs.length).toBeGreaterThan(0);
      expect(s.reminderJobs.every((j) => j.channel === "email")).toBe(true);
    });
  });

  it("WhatsApp campaigns leave out contacts without a WhatsApp number", () => {
    const store = freshStore();
    store.tx((s) => {
      for (const c of s.contacts) s.consentEvents.push({ contactId: c.id, channel: "whatsapp", status: "granted", source: "test", evidence: "test", at: NOW.toISOString() });
      const campaign = { channel: "whatsapp" as const, segment: { tags: [] } };
      const before = audience(s, campaign).length;
      s.contacts.find((c) => c.id === "con_lea")!.whatsappE164 = null;
      expect(audience(s, campaign).length).toBe(before - 1);
    });
  });
});
