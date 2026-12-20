import type { WhatsappTemplateKey, WhatsappTemplateLanguage, WhatsappTemplateRecord } from "@/lib/db/types";
import type { Locale } from "@/lib/i18n/config";
import { whatsappTemplateSample, whatsappTemplateSpecs } from "@/lib/i18n/messages";

export const TEMPLATE_KEYS: WhatsappTemplateKey[] = ["paymentReminder", "orderUpdate", "marketing"];
export const TEMPLATE_LOCALES: Locale[] = ["en", "fr"];
const MAX_BODY = 1024;

/** Variable numbers in order of appearance: "Hi {{1}}, {{2}}" → [1, 2]. */
export function templateVariables(body: string): number[] {
  return [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
}

/**
 * Local checks before anything goes to Meta. Returns English messages (translated by errors.ts);
 * an empty list means the template can be submitted.
 */
export function validateTemplate(t: Pick<WhatsappTemplateRecord, "key" | "name" | "category" | "languages">): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9_]{1,512}$/.test(t.name)) errors.push("Template names use lowercase letters, numbers and underscores only.");
  const expected = whatsappTemplateSpecs[t.key].category === "marketing" ? "MARKETING" : "UTILITY";
  if (t.category !== expected) errors.push(expected === "MARKETING" ? "Marketing templates must use the MARKETING category." : "This template must use the UTILITY category.");
  const needed = whatsappTemplateSpecs[t.key].params.length;
  for (const l of TEMPLATE_LOCALES) {
    const lang = t.languages[l];
    const tag = l.toUpperCase();
    if (!lang?.body.trim()) { errors.push(`${tag}: write the message text.`); continue; }
    if (lang.body.length > MAX_BODY) errors.push(`${tag}: the text is longer than 1024 characters.`);
    const vars = templateVariables(lang.body);
    const distinct = [...new Set(vars)];
    if (distinct.some((n, i) => n !== i + 1)) errors.push(`${tag}: variables must be numbered in order from {{1}}.`);
    if (distinct.length !== needed) errors.push(`${tag}: this template needs exactly ${needed} variable(s), the values the app sends.`);
    if (lang.examples.length < distinct.length || lang.examples.slice(0, distinct.length).some((e) => !e.trim())) errors.push(`${tag}: give an example for each variable.`);
  }
  return errors;
}

/** Fresh record from the suggested texts in lib/i18n/messages.ts (status draft: never sent to Meta). */
export function defaultTemplate(key: WhatsappTemplateKey, name: string, sampleDueDate = "2027-01-15"): WhatsappTemplateRecord {
  const spec = whatsappTemplateSpecs[key];
  const lang = (l: Locale): WhatsappTemplateLanguage => ({ body: spec.body[l], examples: whatsappTemplateSample(key, l, sampleDueDate), status: "draft", rejectedReason: null, metaTemplateId: null, submittedAt: null, lastCheckedAt: null });
  return { key, name, category: spec.category === "marketing" ? "MARKETING" : "UTILITY", languages: { en: lang("en"), fr: lang("fr") } };
}
