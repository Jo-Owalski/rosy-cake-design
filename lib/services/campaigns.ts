import type { DataStore as Store } from "@/lib/db/store";
import type { Campaign, DbState } from "@/lib/db/types";
import { canSend } from "@/lib/domain/consent";
import { audit, DomainError, newId } from "./common";
import { whatsappTemplateLanguage } from "@/lib/i18n/messages";
import { templateVariableCount } from "@/lib/domain/whatsapp-templates";
import { campaignEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";

/** Contacts matching the segment AND holding explicit marketing consent on the channel. */
export function audience(s: Readonly<DbState>, c: Pick<Campaign, "channel" | "segment">) {
  return s.contacts.filter((ct) => {
    if (c.segment.tags.length && !c.segment.tags.some((t) => ct.tags.includes(t))) return false;
    // WhatsApp campaigns go to the WhatsApp number only; contacts without one are left out.
    if (c.channel === "email" ? !ct.email : !ct.whatsappE164) return false;
    return canSend(
      s.consentEvents.filter((e) => e.contactId === ct.id),
      s.suppressions.filter((x) => x.contactId === ct.id).map((x) => x.channel),
      c.channel,
      "marketing",
    );
  });
}

export async function saveCampaign(store: Store, input: Omit<Campaign, "id" | "status" | "createdAt" | "queuedAt"> & { id?: string }, actor: string) {
  return store.tx((s) => {
    if (input.channel === "whatsapp" && !input.templateName) throw new DomainError("WhatsApp campaigns need an approved marketing template name.");
    if (input.channel === "whatsapp") {
      // Only a stored MARKETING template approved in both languages can be used.
      const t = s.whatsappTemplates?.find((x) => x.name === input.templateName);
      if (!t) throw new DomainError("That WhatsApp template does not exist. Choose one from the list.");
      if (t.category !== "MARKETING") throw new DomainError("WhatsApp campaigns must use a MARKETING template.");
      if (t.languages.en.status !== "approved" || t.languages.fr.status !== "approved") throw new DomainError("This template is not approved by Meta yet. Submit it in WhatsApp templates.");
      // {{1}} is the first name (filled per person); {{2}}… are the values typed for this campaign.
      const extra = Math.max(0, templateVariableCount(t) - 1);
      const values = (input.templateParams ?? []).map((v) => v.trim()).slice(0, extra);
      if (values.length < extra || values.some((v) => !v || v.length > 60)) throw new DomainError("Fill in the template values for this campaign.");
      input = { ...input, templateParams: values };
    }
    if (input.channel === "email" && !/unsubscribe|stop/i.test(input.body)) throw new DomainError("Email campaigns must tell people how to unsubscribe.");
    if (input.channel === "email" && input.fr?.body && !/désabonner|desabonner|unsubscribe|stop|arrêt/i.test(input.fr.body)) throw new DomainError("The French email must also say how to unsubscribe (se désabonner).");
    const existing = input.id ? s.campaigns.find((c) => c.id === input.id) : undefined;
    if (existing && existing.status !== "draft") throw new DomainError("Only drafts can be edited.");
    const c: Campaign = existing ?? { id: newId("cmp"), status: "draft", createdAt: new Date().toISOString(), queuedAt: null, name: "", channel: "email", subject: "", body: "", templateName: null, segment: { tags: [] } };
    Object.assign(c, { name: input.name, channel: input.channel, subject: input.subject, body: input.body, templateName: input.templateName, templateParams: input.channel === "whatsapp" ? input.templateParams ?? [] : [], segment: input.segment, fr: input.fr?.subject || input.fr?.body ? input.fr : undefined });
    if (!existing) s.campaigns.push(c);
    audit(s, actor, "campaign.save", c.id, {});
    return c.id;
  });
}

/** Confirm: snapshot recipients (owner confirmed the count). Sending happens per recipient. */
export async function queueCampaign(store: Store, campaignId: string, confirmedCount: number, actor: string) {
  return store.tx((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c || c.status !== "draft") throw new DomainError("Campaign not found or already queued.");
    const list = audience(s, c);
    if (list.length !== confirmedCount) throw new DomainError(`Audience changed to ${list.length}. Review and confirm again.`);
    for (const ct of list) {
      if (!s.campaignRecipients.some((r) => r.campaignId === c.id && r.contactId === ct.id)) // unique logical key
        s.campaignRecipients.push({ campaignId: c.id, contactId: ct.id, status: "queued", providerMessageId: null, error: null });
    }
    c.status = "queued";
    c.queuedAt = new Date().toISOString();
    audit(s, actor, "campaign.queue", c.id, { recipients: list.length });
    return list.length;
  });
}

type Senders = {
  email: (m: { to: string; subject: string; body: string; html?: string }) => Promise<{ id: string }>;
  whatsappMarketing: (to: string, template: string, params: string[], lang?: string) => Promise<{ id: string }>;
};

/** {{1}} first name, then the campaign's values, as many as the approved template has variables. */
function whatsappParamsFor(count: number, campaign: Pick<Campaign, "templateParams">, fullName: string) {
  return [fullName.split(" ")[0] ?? "", ...(campaign.templateParams ?? [])].slice(0, count);
}

/** Cron/worker: send a bounded batch. Consent is re-checked per recipient right before sending. */
export async function sendCampaignBatch(store: Store, senders: Senders, batch = 50) {
  const work = store.read((s) =>
    s.campaignRecipients
      .filter((r) => r.status === "queued")
      .slice(0, batch)
      .map((r) => ({ r, c: s.campaigns.find((x) => x.id === r.campaignId)!, ct: s.contacts.find((x) => x.id === r.contactId)! })),
  );
  const counts = store.read((s) => new Map((s.whatsappTemplates ?? []).map((t) => [t.name, templateVariableCount(t)])));
  const whatsappParams = (c: Campaign, fullName: string) => whatsappParamsFor(counts.get(c.templateName ?? "") ?? 1, c, fullName);
  const footer = store.read((s) => footerFrom(s.settings));
  const out = { sent: 0, skipped: 0, failed: 0 };
  for (const { r, c, ct } of work) {
    const allowed = store.read((s) => audience(s, { channel: c.channel, segment: { tags: [] } }).some((x) => x.id === ct.id));
    if (!allowed) {
      await store.tx((s) => void (s.campaignRecipients.find((x) => x.campaignId === r.campaignId && x.contactId === r.contactId)!.status = "skipped_no_consent"));
      out.skipped++;
      continue;
    }
    // Claim first (only if still queued: another batch may have taken it), and mark as sent before
    // calling the provider: an ambiguous provider result is never re-sent automatically.
    const claimed = await store.tx((s) => {
      const x = s.campaignRecipients.find((y) => y.campaignId === r.campaignId && y.contactId === r.contactId);
      if (!x || x.status !== "queued") return false;
      x.status = "sent";
      return true;
    });
    if (!claimed) continue;
    try {
      // French contacts get the French text when the owner wrote one; English otherwise.
      const locale = ct.preferredLocale ?? "en";
      const useFr = locale === "fr" && !!c.fr?.body;
      const body = (useFr ? c.fr!.body! : c.body).replaceAll("{{name}}", ct.name.split(" ")[0] ?? "");
      const subject = useFr && c.fr?.subject ? c.fr.subject : c.subject;
      const res = c.channel === "email" ? await senders.email({ to: ct.email!, ...campaignEmail(locale, { subject, body }, footer) }) : await senders.whatsappMarketing(ct.whatsappE164!, c.templateName!, whatsappParams(c, ct.name), whatsappTemplateLanguage[locale]);
      await store.tx((s) => void (s.campaignRecipients.find((x) => x.campaignId === r.campaignId && x.contactId === r.contactId)!.providerMessageId = res.id));
      out.sent++;
    } catch (e) {
      await store.tx((s) => {
        const x = s.campaignRecipients.find((y) => y.campaignId === r.campaignId && y.contactId === r.contactId)!;
        x.status = "failed";
        x.error = e instanceof Error ? e.message.slice(0, 200) : "failed";
      });
      out.failed++;
    }
  }
  await store.tx((s) => {
    for (const c of s.campaigns) if (c.status === "queued" && !s.campaignRecipients.some((r) => r.campaignId === c.id && r.status === "queued")) c.status = "sent";
  });
  return out;
}
