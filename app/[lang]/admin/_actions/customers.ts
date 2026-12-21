"use server";

import { campaignEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";

import { z } from "zod";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { runAdmin } from "@/lib/admin/run";
import { getRepos, storeFor } from "@/lib/db/repos";
import { audit, DomainError, newId } from "@/lib/services/common";
import { commitContactImport, parseTags, setContactNumbers, setContactTags } from "@/lib/services/contacts";
import { phoneFormFields, refineWhatsapp, whatsappInput } from "@/lib/domain/phone";
import { sendOwnerMessage, setConversationMode } from "@/lib/services/conversations";
import { queueCampaign, saveCampaign } from "@/lib/services/campaigns";
import { getEmailProvider, getWhatsAppProvider } from "@/lib/providers";
import { dollarsToCents } from "@/lib/domain/money";
import { localDateTimeToIso } from "@/lib/domain/dates";
import { withLocale } from "@/lib/i18n/config";
import { requestLocale } from "@/lib/i18n/server";

// Conversations ------------------------------------------------------------
export async function takeoverAction(conversationId: string, mode: "auto" | "human") {
  return runAdmin(`/admin/conversations/${conversationId}`, async (actor) => setConversationMode(await storeFor({ conversationIds: [conversationId] }), conversationId, mode, actor), mode === "human" ? "You have taken over. The assistant will not reply." : "Assistant resumed for new messages.");
}

export async function ownerReplyAction(conversationId: string, form: FormData) {
  return runAdmin(
    `/admin/conversations/${conversationId}`,
    async (actor) => sendOwnerMessage(await storeFor({ conversationIds: [conversationId] }), await getWhatsAppProvider(), conversationId, String(form.get("body") ?? ""), actor),
    (r) => ((r as { usedTemplate: boolean }).usedTemplate ? "Outside the 24-hour window: sent as your approved template." : "Message sent."),
  );
}

// Contacts -------------------------------------------------------------------
export async function previewImportAction(form: FormData) {
  await requireAdmin();
  const csv = String(form.get("csv") ?? "").slice(0, 20_000);
  const tags = String(form.get("tags") ?? "").slice(0, 200);
  redirect(withLocale(await requestLocale(), `/admin/contacts?csv=${encodeURIComponent(csv)}&tags=${encodeURIComponent(tags)}`));
}

export async function commitImportAction(form: FormData) {
  return runAdmin("/admin/contacts", (actor) => commitContactImport(getRepos().contacts, String(form.get("csv") ?? "").slice(0, 20_000), parseTags(String(form.get("tags") ?? "")), actor), (n) => `${n} new contact(s) imported. No marketing consent was assumed.`);
}

const numbersSchema = z.object(phoneFormFields).superRefine(refineWhatsapp);

export async function contactNumbersAction(contactId: string, form: FormData) {
  return runAdmin("/admin/contacts", async (actor) => {
    const d = numbersSchema.parse(Object.fromEntries(form));
    await setContactNumbers(getRepos().contacts, contactId, { phone: d.phone, whatsapp: whatsappInput(d) }, actor);
  }, "Contact numbers saved");
}

export async function tagsAction(contactId: string, form: FormData) {
  return runAdmin("/admin/contacts", (actor) => setContactTags(getRepos().contacts, contactId, parseTags(String(form.get("tags") ?? "")), actor), "Tags saved");
}

// Campaigns --------------------------------------------------------------------
const campaignSchema = z.object({
  name: z.string().trim().min(2).max(80),
  channel: z.enum(["email", "whatsapp"]),
  subject: z.string().max(120).default(""),
  body: z.string().trim().min(5).max(4000),
  templateName: z.string().trim().max(80).optional(),
  tags: z.string().max(200).default(""),
});

export async function saveCampaignAction(campaignId: string | null, form: FormData) {
  return runAdmin("/admin/campaigns", async (actor) => {
    const d = campaignSchema.parse(Object.fromEntries(form));
    const tags = form.getAll("tags").map(String).join(",");
    return saveCampaign(await storeFor({ allCampaigns: true, whatsappTemplates: true }), { id: campaignId ?? undefined, name: d.name, channel: d.channel, subject: d.subject, body: d.body, templateParams: form.getAll("templateParam").map(String), templateName: d.channel === "whatsapp" ? d.templateName || null : null, segment: { tags: parseTags(tags) }, fr: { subject: String(form.get("subjectFr") ?? "").trim().slice(0, 150) || undefined, body: String(form.get("bodyFr") ?? "").trim().slice(0, 5000) || undefined } }, actor);
  }, "Draft saved");
}

/** Test send goes only to the owner's own notification address. */
export async function testCampaignAction(campaignId: string) {
  return runAdmin("/admin/campaigns", async (actor) => {
    const store = await storeFor({ allCampaigns: true });
    const { c, to } = store.read((s) => ({ c: s.campaigns.find((x) => x.id === campaignId), to: s.settings.ownerNotifyEmail }));
    if (!c) throw new DomainError("Campaign not found");
    if (c.channel !== "email") throw new DomainError("Test sends are available for email campaigns. Test WhatsApp templates from Meta's template manager.");
    if (!to) throw new DomainError("Set the owner notification email in Settings first.");
    const footer = (await storeFor({})).read((s) => footerFrom(s.settings));
    const built = campaignEmail(await requestLocale(), { subject: c.subject, body: c.body }, footer);
    await (await getEmailProvider("marketing")).send({ to, ...built, subject: `[TEST] ${built.subject}` });
    await store.tx((s) => audit(s, actor, "campaign.test", c.id, {}));
  }, "Test sent to your notification email");
}

export async function queueCampaignAction(campaignId: string, form: FormData) {
  return runAdmin("/admin/campaigns", async (actor) => queueCampaign(await storeFor({ allCampaigns: true, allContacts: true }), campaignId, Number(form.get("confirmedCount")), actor), (n) => `Queued for ${n} recipient(s). Sending runs in small batches from the scheduled job.`);
}

// Promotions -------------------------------------------------------------------
const promoSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{0,30}$/, "Codes use letters, numbers and dashes").optional(),
  kind: z.enum(["percent", "fixed"]),
  value: z.string().min(1),
  minSpend: z.string().default("0"),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  usageLimit: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().int().min(1).nullable()),
});

export async function createPromotionAction(form: FormData) {
  return runAdmin("/admin/promotions", async (actor) => {
    const d = promoSchema.parse(Object.fromEntries(form));
    const value = d.kind === "percent" ? Math.round(Number(d.value) * 100) : dollarsToCents(d.value);
    if (!Number.isInteger(value) || value <= 0 || (d.kind === "percent" && value > 10_000)) throw new DomainError("Enter a valid discount value.");
    await (await storeFor({ allPromotions: true })).tx((s) => {
      if (d.code && s.promotions.some((p) => p.code === d.code)) throw new DomainError("That code already exists.");
      const id = newId("promo");
      s.promotions.push({
        id, name: d.name, code: d.code || null, kind: d.kind, value, minSpendCents: dollarsToCents(d.minSpend || "0"),
        startsAt: d.startsAt ? localDateTimeToIso(d.startsAt) : null,
        endsAt: d.endsAt ? localDateTimeToIso(d.endsAt, "23:59:59") : null,
        eligibleProductIds: [], usageLimit: d.usageLimit, usageCount: 0, active: true, showOnStorefront: form.get("showOnStorefront") === "on",
      });
      audit(s, actor, "promotion.create", id, {});
    });
  }, "Promotion created");
}

export async function promotionToggleAction(promotionId: string) {
  return runAdmin("/admin/promotions", async (actor) => {
    await (await storeFor({ allPromotions: true })).tx((s) => {
      const p = s.promotions.find((x) => x.id === promotionId);
      if (!p) throw new DomainError("Promotion not found");
      p.active = !p.active;
      audit(s, actor, "promotion.toggle", p.id, { active: p.active });
    });
  }, "Promotion updated");
}
