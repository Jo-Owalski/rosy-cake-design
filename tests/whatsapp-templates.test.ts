import { describe, expect, it, vi } from "vitest";
import { defaultTemplate, validateTemplate } from "@/lib/domain/whatsapp-templates";
import { refreshTemplateStatus, saveTemplate, submitTemplate, templateRecord } from "@/lib/services/whatsapp-templates";
import { mapMetaTemplateStatus, mockTemplateManager, type WhatsAppTemplateManager } from "@/lib/providers/whatsapp";
import { DomainError } from "@/lib/services/common";
import { freshStore, NOW } from "./helpers";

const edit = (over: Partial<{ name: string; en: string; fr: string; ex: string[] }> = {}) => ({
  name: over.name ?? "payment_reminder_v2",
  languages: {
    en: { body: over.en ?? "Hi {{1}}, order {{2}}: {{3}} due {{4}}.", examples: over.ex ?? ["Marie", "RCD-1", "$45.00", "Jan 15"] },
    fr: { body: over.fr ?? "Bonjour {{1}}, commande {{2}} : {{3}} dû le {{4}}.", examples: over.ex ?? ["Marie", "RCD-1", "45,00 $", "15 janv."] },
  },
});

describe("WhatsApp template validation (before anything goes to Meta)", () => {
  it("accepts the seeded suggestions", () => {
    for (const k of ["paymentReminder", "orderUpdate", "marketing"] as const) expect(validateTemplate(defaultTemplate(k, `${k.toLowerCase()}_x`))).toEqual([]);
  });

  it("rejects bad names, wrong category, out-of-order variables, wrong count, missing examples, long text", () => {
    const t = defaultTemplate("paymentReminder", "Payment Reminder");
    expect(validateTemplate(t)).toContain("Template names use lowercase letters, numbers and underscores only.");
    expect(validateTemplate({ ...defaultTemplate("marketing", "offer"), category: "UTILITY" })).toContain("Marketing templates must use the MARKETING category.");
    const order = defaultTemplate("paymentReminder", "ok_name");
    order.languages.en.body = "Hi {{2}}, {{1}} {{3}} {{4}}";
    expect(validateTemplate(order)).toContain("EN: variables must be numbered in order from {{1}}.");
    const count = defaultTemplate("orderUpdate", "ok_name");
    count.languages.fr.body = "Bonjour {{1}} {{2}}";
    expect(validateTemplate(count)).toContain("FR: this template needs exactly 1 variable(s), the values the app sends.");
    const ex = defaultTemplate("marketing", "ok_name");
    ex.languages.en.examples = [""];
    expect(validateTemplate(ex)).toContain("EN: give an example for each variable.");
    const long = defaultTemplate("orderUpdate", "ok_name");
    long.languages.en.body = `{{1}} ${"x".repeat(1100)}`;
    expect(validateTemplate(long)).toContain("EN: the text is longer than 1024 characters.");
  });

  it("maps Meta status words", () => {
    expect(["APPROVED", "REJECTED", "PAUSED", "PENDING", "weird"].map(mapMetaTemplateStatus)).toEqual(["approved", "rejected", "paused", "pending", "not_checked"]);
  });
});

describe("saving, submitting and checking templates", () => {
  it("saves texts, mirrors the name into settings for the senders, and audits", async () => {
    const store = freshStore();
    await saveTemplate(store, "paymentReminder", edit(), "owner");
    store.read((s) => {
      expect(s.settings.whatsappTemplates.paymentReminder).toBe("payment_reminder_v2");
      expect(templateRecord(s, "paymentReminder").languages.fr.status).toBe("draft");
      expect(s.audit.at(-1)).toMatchObject({ action: "whatsapp_template.save", target: "paymentReminder" });
    });
    await expect(saveTemplate(store, "paymentReminder", edit({ en: "Hi {{1}}" }), "owner")).rejects.toThrow("EN: this template needs exactly 4 variable(s), the values the app sends.");
    expect(store.read((s) => s.settings.whatsappTemplates.paymentReminder)).toBe("payment_reminder_v2"); // nothing half-saved
  });

  it("mock submit → in review, check status → approved; each step audited; nothing resent while in review", async () => {
    const store = freshStore();
    const manager = mockTemplateManager();
    const spy = vi.spyOn(manager, "submitTemplate");
    await submitTemplate(store, manager, "marketing", "owner", NOW);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls.map((c) => [c[0].language, c[0].category])).toEqual([["en", "MARKETING"], ["fr", "MARKETING"]]);
    store.read((s) => {
      const r = templateRecord(s, "marketing");
      expect([r.languages.en.status, r.languages.fr.status]).toEqual(["pending", "pending"]);
      expect(r.languages.en.submittedAt).toBe(NOW.toISOString());
      expect(s.audit.at(-1)).toMatchObject({ action: "whatsapp_template.submit", meta: { provider: "mock", languages: "en,fr" } });
    });
    await expect(submitTemplate(store, manager, "marketing", "owner", NOW)).rejects.toThrow("Both languages are already submitted or approved.");
    await refreshTemplateStatus(store, manager, "marketing", "owner", NOW);
    store.read((s) => {
      expect(templateRecord(s, "marketing").languages.fr.status).toBe("approved");
      expect(s.audit.at(-1)?.action).toBe("whatsapp_template.refresh");
    });
  });

  it("never calls Meta when local validation fails, and turns provider errors into owner messages", async () => {
    const store = freshStore();
    await store.tx((s) => { s.whatsappTemplates!.find((t) => t.key === "orderUpdate")!.name = "Bad Name"; });
    const manager: WhatsAppTemplateManager = { name: "meta", submitTemplate: vi.fn(), getTemplateStatus: vi.fn() };
    await expect(submitTemplate(store, manager, "orderUpdate", "owner")).rejects.toThrow("Template names use lowercase");
    expect(manager.submitTemplate).not.toHaveBeenCalled();
    const failing: WhatsAppTemplateManager = { name: "meta", submitTemplate: async () => { throw new Error("Meta template API error 400 (100): Invalid parameter"); }, getTemplateStatus: async () => [] };
    await expect(submitTemplate(store, failing, "marketing", "owner")).rejects.toBeInstanceOf(DomainError);
  });
});

describe("WhatsApp campaigns can only use an approved MARKETING template", () => {
  const campaign = (templateName: string) => ({ name: "Spring", channel: "whatsapp" as const, subject: "", body: "Spring offer", templateName, segment: { tags: [] } });

  it("rejects unknown, non-marketing and not-yet-approved templates, accepts an approved one", async () => {
    const { saveCampaign } = await import("@/lib/services/campaigns");
    const store = freshStore();
    await expect(saveCampaign(store, campaign("made_up_name"), "owner")).rejects.toThrow("That WhatsApp template does not exist. Choose one from the list.");
    await expect(saveCampaign(store, campaign("payment_reminder_demo"), "owner")).rejects.toThrow("WhatsApp campaigns must use a MARKETING template.");
    await expect(saveCampaign(store, campaign("seasonal_offer_demo"), "owner")).rejects.toThrow("This template is not approved by Meta yet. Submit it in WhatsApp templates.");
    const manager = mockTemplateManager();
    await submitTemplate(store, manager, "marketing", "owner", NOW);
    await refreshTemplateStatus(store, manager, "marketing", "owner", NOW);
    await expect(saveCampaign(store, campaign("seasonal_offer_demo"), "owner")).resolves.toBeTruthy();
  });
});
