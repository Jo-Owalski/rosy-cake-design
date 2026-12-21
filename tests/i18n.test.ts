import { createMockRepos } from "@/lib/db/repos/mock";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";
import adminEn from "@/lib/i18n/dictionaries/admin-en";
import adminFr from "@/lib/i18n/dictionaries/admin-fr";
import { documentLabels } from "@/lib/i18n/documents";
import { localeFromPath, negotiateLocale, stripLocale, withLocale } from "@/lib/i18n/config";
import { translateError } from "@/lib/i18n/errors";
import { translateAdmin } from "@/lib/i18n/admin-messages";
import { localizeProduct, localizeSettings } from "@/lib/i18n/content";
import { assistantLanguageRule, customerLocale, detectLocale, reminderEmail } from "@/lib/i18n/messages";
import { formatMoney } from "@/lib/i18n/format";
import { assistantInstructions } from "@/lib/ai/prompts";
import { audience, queueCampaign, saveCampaign, sendCampaignBatch } from "@/lib/services/campaigns";
import { commitContactImport, recordConsent, upsertContact } from "@/lib/services/contacts";
import { createStandardOrder } from "@/lib/services/orders";
import { issueDocument, renderInvoicePdf } from "@/lib/services/invoices";
import { handleInbound } from "@/lib/services/conversations";
import { mockWhatsAppProvider } from "@/lib/providers/whatsapp";
import { baseOrder, freshStore, NOW, openDate } from "./helpers";

/** Every leaf path of a nested object, e.g. "cart.title" or "home.steps.0.title". */
function keys(o: unknown, prefix = ""): string[] {
  if (o === null || typeof o !== "object") return [prefix];
  return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
function leaves(o: unknown): string[] {
  if (typeof o === "string") return [o];
  if (o === null || typeof o !== "object") return [];
  return Object.values(o as Record<string, unknown>).flatMap(leaves);
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe("dictionaries", () => {
  it.each([
    ["storefront", en, fr],
    ["admin", adminEn, adminFr],
    ["documents", documentLabels.en, documentLabels.fr],
  ])("%s: French has exactly the English keys, no empty strings, same {placeholders}", (_name, a, b) => {
    expect(keys(b).sort()).toEqual(keys(a).sort());
    expect(leaves(b).every((s) => s.trim().length > 0)).toBe(true);
    const ka = keys(a);
    const get = (o: unknown, path: string) => path.split(".").reduce<unknown>((x, k) => (x as Record<string, unknown>)?.[k], o);
    for (const k of ka) {
      const va = get(a, k);
      if (typeof va === "string") expect(placeholders(get(b, k) as string), k).toBe(placeholders(va));
    }
  });
});

describe("locale routing helpers", () => {
  it("adds, swaps and strips the locale prefix", () => {
    expect(withLocale("fr", "/")).toBe("/fr");
    expect(withLocale("fr", "/en/menu/vanilla?x=1")).toBe("/fr/menu/vanilla?x=1");
    expect(withLocale("en", "/custom?type=catering")).toBe("/en/custom?type=catering");
    expect(stripLocale("/fr")).toBe("/");
    expect(stripLocale("/french-pastry")).toBe("/french-pastry");
    expect(localeFromPath("/fr/admin")).toBe("fr");
  });
  it("negotiates Accept-Language with q-values and falls back to English", () => {
    expect(negotiateLocale("fr-CA,fr;q=0.9,en;q=0.8")).toBe("fr");
    expect(negotiateLocale("en-US,fr;q=0.5")).toBe("en");
    expect(negotiateLocale("de-DE")).toBe("en");
    expect(negotiateLocale(null)).toBe("en");
  });
});

describe("translations of messages and content", () => {
  it("translates known errors and leaves unknown ones in English", () => {
    expect(translateError("Incorrect password.", "fr")).not.toBe("Incorrect password.");
    expect(translateError("Please allow at least 3 days' notice.", "fr")).toMatch(/3/);
    expect(translateError("Something new", "fr")).toBe("Something new");
    expect(translateError("Incorrect password.", "en")).toBe("Incorrect password.");
    expect(translateAdmin("Something new", "fr")).toBe("Something new");
  });
  it("the demo menu ships in French", () => {
    const p = freshStore().read((s) => s.products.find((x) => x.id === "prd_vanilla")!);
    const l = localizeProduct(p, "fr");
    expect(l.name).toBe("Gâteau de fête à la vanille");
    expect(l.flavours).toEqual(p.flavours); // stored values stay English
    expect(l.flavourLabels[0]).toBe("Vanille");
    expect(l.variants[0].priceCents).toBe(p.variants[0].priceCents);
  });
  it("French content overlays fall back to English field by field", () => {
    const store = freshStore();
    const p = { ...store.read((s) => s.products[0]), fr: undefined };
    const withFr = { ...p, fr: { name: "Gâteau test" } };
    const l = localizeProduct(withFr, "fr");
    expect(l.name).toBe("Gâteau test");
    expect(l.summary).toBe(p.summary);
    expect(localizeProduct(withFr, "en").name).toBe(p.name);
    const s = { ...store.read((x) => x.settings), fr: undefined };
    const frSettings = localizeSettings({ ...s, fr: { taxLabel: "TPS" } }, "fr");
    expect(frSettings.taxLabel).toBe("TPS");
    expect(frSettings.serviceArea).toBe(s.serviceArea);
    expect(localizeSettings(s, "fr")).toBe(s);
  });
  it("money is formatted per locale from integer cents", () => {
    expect(formatMoney(12345, "en")).toBe("$123.45");
    expect(formatMoney(12345, "fr").replace(/\s/g, " ")).toBe("123,45 $");
  });
});

describe("customer language is saved and used", () => {
  it("upsertContact stores the language and updates it on the next order", () => {
    const store = freshStore();
    void store.tx((s) => {
      const c = upsertContact(s, { name: "Chloé", email: "chloe@example.com", locale: "fr" });
      expect(c.preferredLocale).toBe("fr");
      expect(upsertContact(s, { name: "Chloé", email: "chloe@example.com", locale: "en" }).preferredLocale).toBe("en");
    });
  });
  it("orders keep the language they were placed in", async () => {
    const store = freshStore();
    const r = await createStandardOrder(store, { ...baseOrder(openDate(5)), locale: "fr" }, NOW);
    expect(store.read((s) => s.orders.find((o) => o.id === r.orderId)!.locale)).toBe("fr");
    expect(customerLocale({ locale: "fr" }, { preferredLocale: "en" })).toBe("fr");
    expect(customerLocale(null, { preferredLocale: "fr" })).toBe("fr");
    expect(customerLocale(null, null)).toBe("en");
  });
  it("contact import reads an optional language column", async () => {
    const store = freshStore();
    await commitContactImport(createMockRepos(store).contacts, "name,phone,email,language\nMarie,(403) 262-1234,,fr\nSam,(403) 262-9876,,\n", [], "owner");
    expect(store.read((s) => s.contacts.find((c) => c.name === "Marie")!.preferredLocale)).toBe("fr");
    expect(store.read((s) => s.contacts.find((c) => c.name === "Sam")!.preferredLocale)).toBe("en");
  });
});

describe("outbound messages in the customer's language", () => {
  it("reminder email is written in French with the same amount", () => {
    const m = reminderEmail("fr", { kind: "balance", name: "Léa", orderNumber: "RCD-7", amountCents: 12000, dueDate: "2027-03-10" });
    expect(m.subject).toMatch(/RCD-7/);
    expect(m.body).toMatch(/120,00/);
    expect(m.body).not.toMatch(/Hello|balance/i);
  });
  it("campaigns send the French version to French customers and the English one to others", async () => {
    const store = freshStore();
    await store.tx((s) => {
      recordConsent(s, "con_noah", "email", true, "test", "checkbox");
      s.contacts.find((c) => c.id === "con_noah")!.preferredLocale = "fr";
    });
    await expect(
      saveCampaign(store, { name: "S", channel: "email", subject: "Hi", body: "Hello. Reply STOP to unsubscribe.", templateName: null, segment: { tags: [] }, fr: { subject: "Salut", body: "Bonjour." } }, "owner"),
    ).rejects.toThrow(/désabonner/);
    const id = await saveCampaign(store, { name: "S", channel: "email", subject: "Hi", body: "Hello. Reply STOP to unsubscribe.", templateName: null, segment: { tags: [] }, fr: { subject: "Salut", body: "Bonjour. Pour vous désabonner, répondez ARRÊT." } }, "owner");
    const count = store.read((s) => audience(s, s.campaigns.find((c) => c.id === id)!).length);
    await queueCampaign(store, id, count, "owner");
    const sent: { to: string; subject: string }[] = [];
    await sendCampaignBatch(store, { email: async (m) => (sent.push(m), { id: "e" }), whatsappMarketing: async () => ({ id: "w" }) });
    expect(sent.find((m) => m.to === "ava.demo@example.com")?.subject).toBe("Hi");
    expect(sent.find((m) => m.to !== "ava.demo@example.com")?.subject).toBe("Salut");
  });
  it("the assistant is told the customer's language and never to change numbers", () => {
    const s = freshStore().read((x) => x.settings);
    expect(assistantInstructions(s, "fr")).toContain(assistantLanguageRule("fr"));
    expect(assistantInstructions(s)).toMatch(/language the customer writes in/);
    expect(assistantLanguageRule("fr")).toMatch(/never change any number/);
  });
  it("a new WhatsApp contact writing in French is saved as French; a saved choice is not flipped", async () => {
    expect(detectLocale("Bonjour, combien pour un gâteau?")).toBe("fr");
    expect(detectLocale("ok")).toBeNull();
    const store = freshStore();
    const provider = mockWhatsAppProvider(async () => "x");
    const msg = { providerMessageId: "wamid.fr1", fromE164: "+14035550199", timestamp: NOW.toISOString(), type: "text" as const, text: "Bonjour, je voudrais un gâteau svp", mediaId: null, isEcho: false };
    await handleInbound(store, msg, { provider, reply: async () => "" }, NOW);
    expect(store.read((s) => s.contacts.find((c) => c.phoneE164 === "+14035550199")!.preferredLocale)).toBe("fr");
    await store.tx((s) => void (s.contacts.find((c) => c.phoneE164 === "+14035550199")!.preferredLocale = "en"));
    await handleInbound(store, { ...msg, providerMessageId: "wamid.fr2" }, { provider, reply: async () => "" }, NOW);
    expect(store.read((s) => s.contacts.find((c) => c.phoneE164 === "+14035550199")!.preferredLocale)).toBe("en");
  });
  it("French orders render French PDFs (accents kept, no crash)", async () => {
    const store = freshStore();
    const r = await createStandardOrder(store, { ...baseOrder(openDate(5)), locale: "fr", name: "Hélène Côté" }, NOW);
    const inv = await issueDocument(store, { orderId: r.orderId, kind: "invoice", actor: "owner" }, NOW);
    const bytes = await renderInvoicePdf(inv, true);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getTitle()).toContain(inv.number);
    expect(pdf.getPageCount()).toBe(1);
  });
});

describe("WhatsApp template specs", () => {
  it("parameter lists match what the app sends and every placeholder is filled in both languages", async () => {
    const { whatsappTemplateSpecs, whatsappTemplateSample, fillTemplate, reminderTemplateParams } = await import("@/lib/i18n/messages");
    expect(whatsappTemplateSpecs.paymentReminder.params).toHaveLength(reminderTemplateParams("en", { name: "A", orderNumber: "B", amountCents: 1, dueDate: "2026-12-31" }).length);
    for (const key of ["paymentReminder", "orderUpdate", "marketing"] as const)
      for (const l of ["en", "fr"] as const) {
        const spec = whatsappTemplateSpecs[key];
        const used = new Set([...spec.body[l].matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1])));
        expect([...used].sort()).toEqual(spec.params.map((_, i) => i + 1));
        expect(fillTemplate(spec.body[l], whatsappTemplateSample(key, l, "2026-12-31"))).not.toMatch(/\{\{\d+\}\}/);
      }
  });

  it("French copy uses « retrait » for pickup, never « cueillette »", () => {
    expect(JSON.stringify([fr, adminFr]).toLowerCase()).not.toContain("cueillette");
    expect(JSON.stringify([fr, adminFr]).toLowerCase()).not.toContain("soumission");
  });
});

describe("no English left on French pages", () => {
  const ENGLISH = /\b(Save|Cancel|Edit|Delete|Search|Submit|Close|Loading|Settings|Preview|Previous|Next|Reset|Upload|Remove)\b/;
  const values = (o: unknown, path = ""): [string, string][] =>
    typeof o === "string" ? [[path, o]] : o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => values(v, path ? `${path}.${k}` : k)) : [];

  it("French dictionaries contain no common English UI words", () => {
    const hits = [...values(fr, "fr"), ...values(adminFr, "adminFr")].filter(([path, v]) => ENGLISH.test(v) && !/switchTo|switchLanguage/.test(path));
    expect(hits).toEqual([]);
  });

  it("admin and storefront components have no hard-coded English button text", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".tsx")) files.push(p); } };
    ["app", "components"].forEach(walk);
    const literal = />\s*(Save|Cancel|Edit|Delete|Search|Submit|Close|Preview|Previous|Next|Reset)\s*</;
    expect(files.filter((f) => !f.includes(`${join("components", "ui")}`) && literal.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
