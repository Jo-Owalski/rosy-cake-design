import type { DataStore as Store } from "@/lib/db/store";
import type { DbState, WhatsappTemplateKey, WhatsappTemplateRecord } from "@/lib/db/types";
import type { WhatsAppTemplateManager } from "@/lib/providers/whatsapp";
import { defaultTemplate, TEMPLATE_KEYS, TEMPLATE_LOCALES, validateTemplate } from "@/lib/domain/whatsapp-templates";
import { whatsappTemplateLanguage } from "@/lib/i18n/messages";
import { audit, DomainError } from "./common";

/** The record for a key (older data without records gets a draft from the settings name). */
export function templateRecord(s: Readonly<DbState>, key: WhatsappTemplateKey): WhatsappTemplateRecord {
  return s.whatsappTemplates?.find((t) => t.key === key) ?? defaultTemplate(key, s.settings.whatsappTemplates[key]);
}

function mutableRecord(s: DbState, key: WhatsappTemplateKey): WhatsappTemplateRecord {
  if (!TEMPLATE_KEYS.includes(key)) throw new DomainError("Unknown template.");
  s.whatsappTemplates ??= TEMPLATE_KEYS.map((k) => defaultTemplate(k, s.settings.whatsappTemplates[k]));
  let r = s.whatsappTemplates.find((t) => t.key === key);
  if (!r) s.whatsappTemplates.push((r = defaultTemplate(key, s.settings.whatsappTemplates[key])));
  return r;
}

/** Provider failures become a message for the owner (shown in the dashboard), never a crash. */
async function providerCall<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw new DomainError(e instanceof Error ? e.message.slice(0, 300) : "Meta template API error");
  }
}

export type TemplateEdit = { name: string; languages: Record<"en" | "fr", { body: string; examples: string[] }> };

/**
 * Owner edits name and texts. A changed text goes back to draft (Meta reviews each version).
 * The name is mirrored into settings.whatsappTemplates, which the senders read.
 */
export async function saveTemplate(store: Store, key: WhatsappTemplateKey, edit: TemplateEdit, actor: string) {
  return store.tx((s) => {
    const r = mutableRecord(s, key);
    const next: WhatsappTemplateRecord = structuredClone(r);
    next.name = edit.name.trim();
    for (const l of TEMPLATE_LOCALES) {
      const e = edit.languages[l];
      const lang = next.languages[l];
      const changed = lang.body !== e.body.trim() || lang.examples.join("\u0000") !== e.examples.map((x) => x.trim()).join("\u0000") || r.name !== next.name;
      lang.body = e.body.trim();
      lang.examples = e.examples.map((x) => x.trim());
      if (changed) Object.assign(lang, { status: "draft", rejectedReason: null, metaTemplateId: null, submittedAt: null, lastCheckedAt: null });
    }
    const errors = validateTemplate(next);
    if (errors.length) throw new DomainError(errors[0]);
    Object.assign(r, next);
    s.settings.whatsappTemplates = { ...s.settings.whatsappTemplates, [key]: next.name };
    audit(s, actor, "whatsapp_template.save", key, { name: next.name });
  });
}

/** Explicit owner action: submit both languages for review. Validated locally first. */
export async function submitTemplate(store: Store, manager: WhatsAppTemplateManager, key: WhatsappTemplateKey, actor: string, now = new Date()) {
  const r = store.read((s) => templateRecord(s, key));
  const errors = validateTemplate(r);
  if (errors.length) throw new DomainError(errors[0]);
  const results: { locale: "en" | "fr"; id: string; status: string }[] = [];
  for (const l of TEMPLATE_LOCALES) {
    const lang = r.languages[l];
    if (lang.status === "approved" || lang.status === "pending") continue; // already under review or live
    const res = await providerCall(() => manager.submitTemplate({ name: r.name, language: whatsappTemplateLanguage[l], category: r.category, bodyText: lang.body, examples: lang.examples }));
    results.push({ locale: l, ...res });
  }
  if (!results.length) throw new DomainError("Both languages are already submitted or approved.");
  await store.tx((s) => {
    const rec = mutableRecord(s, key);
    for (const x of results) Object.assign(rec.languages[x.locale], { status: x.status, metaTemplateId: x.id, submittedAt: now.toISOString(), rejectedReason: null });
    audit(s, actor, "whatsapp_template.submit", key, { provider: manager.name, languages: results.map((x) => x.locale).join(",") });
  });
  return results;
}

/** Explicit owner action: read the review status from Meta (mock: approved). */
export async function refreshTemplateStatus(store: Store, manager: WhatsAppTemplateManager, key: WhatsappTemplateKey, actor: string, now = new Date()) {
  const r = store.read((s) => templateRecord(s, key));
  const remote = await providerCall(() => manager.getTemplateStatus(r.name));
  await store.tx((s) => {
    const rec = mutableRecord(s, key);
    for (const l of TEMPLATE_LOCALES) {
      const lang = rec.languages[l];
      if (!lang.submittedAt && !remote.length) continue;
      const hit = remote.find((x) => x.language === whatsappTemplateLanguage[l] || x.language.startsWith(`${whatsappTemplateLanguage[l]}_`));
      if (hit) Object.assign(lang, { status: hit.status, metaTemplateId: hit.id, rejectedReason: hit.rejectedReason });
      else if (lang.submittedAt) lang.status = "not_checked";
      lang.lastCheckedAt = now.toISOString();
    }
    audit(s, actor, "whatsapp_template.refresh", key, { provider: manager.name, found: remote.length });
  });
}
