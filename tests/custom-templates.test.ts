import { describe, expect, it } from "vitest";
import { isStopMessage } from "@/lib/domain/consent";
import { templateVariableCount, validateTemplate } from "@/lib/domain/whatsapp-templates";
import { promoCodeTemplateSuggestion } from "@/lib/i18n/messages";
import { createCustomTemplate, customTemplates, deleteCustomTemplate, saveTemplate, type TemplateEdit } from "@/lib/services/whatsapp-templates";
import { saveCampaign, sendCampaignBatch } from "@/lib/services/campaigns";
import { recordConsent } from "@/lib/services/contacts";
import { freshStore } from "./helpers";

const promo = (): TemplateEdit => ({
  name: promoCodeTemplateSuggestion.name,
  label: "Promo code",
  languages: {
    en: { body: promoCodeTemplateSuggestion.body.en, examples: [...promoCodeTemplateSuggestion.examples.en] },
    fr: { body: promoCodeTemplateSuggestion.body.fr, examples: [...promoCodeTemplateSuggestion.examples.fr] },
  },
});

describe("owner's own WhatsApp marketing templates", () => {
  it("the promo-code suggestion is valid and has 4 variables in both languages", async () => {
    const store = freshStore();
    const key = await createCustomTemplate(store, promo(), "owner");
    const r = store.read((s) => customTemplates(s))[0];
    expect(r.key).toBe(key);
    expect(r.category).toBe("MARKETING");
    expect(r.languages.fr.status).toBe("draft");
    expect(templateVariableCount(r)).toBe(4);
  });

  it("refuses duplicate names, texts that start or end with a variable, and different variables per language", async () => {
    const store = freshStore();
    await createCustomTemplate(store, promo(), "owner");
    await expect(createCustomTemplate(store, promo(), "owner")).rejects.toThrow(/already uses this name/);
    const bad = promo();
    bad.name = "ends_with_var";
    bad.languages.en.body = "Hi {{1}}, your code is {{2}}";
    await expect(createCustomTemplate(store, bad, "owner")).rejects.toThrow(/cannot start or end/);
    const mismatch = promo();
    mismatch.name = "mismatch";
    mismatch.languages.fr.body = "Bonjour {{1}}, une nouveauté arrive. Répondez ARRÊT pour ne plus recevoir nos offres.";
    mismatch.languages.fr.examples = ["Marie"];
    await expect(createCustomTemplate(store, mismatch, "owner")).rejects.toThrow(/same variables/);
  });

  it("a campaign must fill {{2}}… and sends first name + those values; the template cannot be deleted while used", async () => {
    const store = freshStore();
    const key = await createCustomTemplate(store, promo(), "owner");
    // Simulate Meta approval in both languages.
    await store.tx((s) => s.whatsappTemplates!.filter((t) => t.key === key).forEach((t) => { t.languages.en.status = "approved"; t.languages.fr.status = "approved"; }));
    const base = { name: "Spring", channel: "whatsapp" as const, subject: "", body: "Spring promo", templateName: promoCodeTemplateSuggestion.name, segment: { tags: [] } };
    await expect(saveCampaign(store, { ...base, templateParams: ["15%"] }, "owner")).rejects.toThrow(/template values/);
    const id = await saveCampaign(store, { ...base, templateParams: ["15%", "SPRING15", "May 31"] }, "owner");
    await expect(deleteCustomTemplate(store, key, "owner")).rejects.toThrow(/campaign uses this template/);
    // Queue directly to one consenting WhatsApp contact and send.
    await store.tx((s) => {
      recordConsent(s, "con_lea", "whatsapp", true, "test", "checkbox");
      s.campaigns.find((c) => c.id === id)!.status = "queued";
      s.campaignRecipients.push({ campaignId: id, contactId: "con_lea", status: "queued", providerMessageId: null, error: null });
    });
    const sent: string[][] = [];
    await sendCampaignBatch(store, { email: async () => ({ id: "e" }), whatsappMarketing: async (_to, _t, params) => (sent.push(params), { id: "w" }) });
    expect(sent).toHaveLength(1);
    expect(sent[0].slice(1)).toEqual(["15%", "SPRING15", "May 31"]);
    expect(sent[0]).toHaveLength(4);
  });

  it("the app's own templates keep their rules and cannot be deleted", async () => {
    const store = freshStore();
    await expect(deleteCustomTemplate(store, "marketing", "owner")).rejects.toThrow(/cannot be deleted/);
    const r = store.read((s) => s.whatsappTemplates!.find((t) => t.key === "paymentReminder")!);
    expect(validateTemplate(r)).toEqual([]);
    await expect(saveTemplate(store, "paymentReminder", { name: r.name, languages: { en: { body: "Hi {{1}}", examples: ["Marie"] }, fr: { body: r.languages.fr.body, examples: r.languages.fr.examples } } }, "owner")).rejects.toThrow(/exactly 4/);
  });
});

describe("WhatsApp opt-out keywords (English and French)", () => {
  it.each(["STOP", "stop.", "Arrêt", "ARRET!", "arrêt ", "Désabonner", "unsubscribe"])("%s unsubscribes", (w) => expect(isStopMessage(w)).toBe(true));
  it.each(["Stop by Saturday?", "arrêtez de m'écrire svp", "merci"])("%s is a normal message", (w) => expect(isStopMessage(w)).toBe(false));
});
