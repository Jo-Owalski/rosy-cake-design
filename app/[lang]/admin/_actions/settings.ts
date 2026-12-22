"use server";

import { z } from "zod";
import { runAdmin } from "@/lib/admin/run";
import { getStore } from "@/lib/db";
import { storeFor } from "@/lib/db/repos";
import { CATALOGUE_TAG } from "@/lib/db/repos/public-catalogue";
import type { DbState } from "@/lib/db/types";
import { env } from "@/lib/config/env";
import { audit, DomainError } from "@/lib/services/common";
import { CREDENTIAL_FIELDS, setCredential } from "@/lib/services/credentials";
import { aiSettingsSchema } from "@/lib/providers/ai";
import { dollarsToCents } from "@/lib/domain/money";
import { formatCanadianPhone, normalizeCanadianPhone } from "@/lib/domain/phone";
import { isSocialUrl, SOCIAL_LABELS, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/domain/social";
import { credential, getMetaOnboardingApi, getOwnerTestEmailSender, getWhatsAppTemplateManager, providerHealthChecks } from "@/lib/providers";
import { connectWhatsApp, parseSignupResult, requestCoexistenceSync } from "@/lib/services/whatsapp-connection";
import { getAdmin } from "@/lib/auth/admin";
import { testEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";
import { requestLocale } from "@/lib/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { createCustomTemplate, deleteCustomTemplate, refreshTemplateStatus, saveTemplate, submitTemplate } from "@/lib/services/whatsapp-templates";
import { isCustomKey, isSystemKey } from "@/lib/domain/whatsapp-templates";
import { seedState } from "@/fixtures/seed";
import type { NotificationEvent, StoredCredential, WhatsappTemplateKey } from "@/lib/db/types";

const back = (tab: string) => `/admin/settings?tab=${tab}`;
const on = (form: FormData, k: string) => form.get(k) === "on";
const save = async (tab: string, actor: string, fn: (s: DbState) => void) =>
  (await storeFor({})).tx((s) => {
    fn(s);
    audit(s, actor, "settings.update", tab, {});
  });

const businessSchema = z.object({
  name: z.string().trim().min(2).max(60),
  tagline: z.string().max(120),
  heroEyebrow: z.string().max(60),
  heroTitle: z.string().min(5).max(120),
  heroBody: z.string().max(400),
  contactEmail: z.string().email(),
  contactPhone: z.string().trim().max(40).refine((v) => !!normalizeCanadianPhone(v), "Enter a valid Canadian phone number (10 digits)."),
  whatsappBusiness: z.string().trim().max(30).default("").refine((v) => !v || !!normalizeCanadianPhone(v), "Enter a valid Canadian WhatsApp number (10 digits)."),
  address: z.string().max(200),
  serviceArea: z.string().max(200),
  openingHours: z.string().max(600),
  policies: z.string().max(12_000),
  taglineFr: z.string().max(120).default(""),
  heroEyebrowFr: z.string().max(60).default(""),
  heroTitleFr: z.string().max(120).default(""),
  heroBodyFr: z.string().max(400).default(""),
  serviceAreaFr: z.string().max(200).default(""),
  openingHoursFr: z.string().max(600).default(""),
  policiesFr: z.string().max(12_000).default(""),
  ...Object.fromEntries(SOCIAL_NETWORKS.map((n) => [`social_${n}`, z.string().trim().max(300).default("").refine((v) => !v || isSocialUrl(n, v), `Enter the full ${SOCIAL_LABELS[n]} link (https://…${n === "facebook" ? "facebook.com" : n === "youtube" ? "youtube.com" : `${n}.com`}/…).`)])) as Record<`social_${SocialNetwork}`, z.ZodDefault<z.ZodString>>,
});

const parseHours = (raw: string) => raw.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter(([day, h]) => day && h).map(([day, hours]) => ({ day, hours }));
const parsePolicies = (raw: string) => raw.split(/\n-{3,}\n/).map((block) => {
  const [title, ...body] = block.trim().split("\n");
  return { title: title?.trim() ?? "", body: body.join("\n").trim() };
}).filter((p) => p.title && p.body);

export async function saveBusinessAction(form: FormData) {
  return runAdmin(back("business"), async (actor) => {
    const d = businessSchema.parse(Object.fromEntries(form));
    const hours = parseHours(d.openingHours);
    const policies = parsePolicies(d.policies);
    // French storefront text: empty fields fall back to English (lib/i18n/content.ts).
    const heroFr = d.heroTitleFr.trim() ? { eyebrow: d.heroEyebrowFr.trim(), title: d.heroTitleFr.trim(), body: d.heroBodyFr.trim() } : undefined;
    const frFields = {
      tagline: d.taglineFr.trim() || undefined,
      serviceArea: d.serviceAreaFr.trim() || undefined,
      hero: heroFr,
      openingHours: d.openingHoursFr.trim() ? parseHours(d.openingHoursFr) : undefined,
      policies: d.policiesFr.trim() ? parsePolicies(d.policiesFr) : undefined,
    };
    await save("business", actor, (s) => {
      Object.assign(s.settings.brand, { name: d.name, tagline: d.tagline });
      s.settings.hero = { eyebrow: d.heroEyebrow, title: d.heroTitle, body: d.heroBody };
      Object.assign(s.settings, { contactEmail: d.contactEmail, contactPhone: `+1 ${formatCanadianPhone(normalizeCanadianPhone(d.contactPhone))}`, whatsappBusinessE164: d.whatsappBusiness ? normalizeCanadianPhone(d.whatsappBusiness) : null, address: d.address, serviceArea: d.serviceArea, openingHours: hours, policies });
      s.settings.social = Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, (d as Record<string, string>)[`social_${n}`] ?? ""]));
      s.settings.fr = { ...s.settings.fr, ...frFields };
    });
  }, "Business details saved. Live on the storefront now.");
}

const ordersSchema = z.object({
  defaultLeadTimeDays: z.coerce.number().int().min(0).max(365),
  maxDaysAhead: z.coerce.number().int().min(7).max(730),
  dailyCapacity: z.coerce.number().int().min(1).max(200),
  holdMinutes: z.coerce.number().int().min(5).max(1440),
  closedWeekdays: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  blockedDates: z.string().max(4000),
  depositPct: z.coerce.number().min(0).max(100),
  depositDueDaysAfterAcceptance: z.coerce.number().int().min(0).max(60),
  balanceDueDaysBefore: z.coerce.number().int().min(0).max(60),
  quoteValidityDays: z.coerce.number().int().min(1).max(90),
  reminderOffsets: z.string().max(60),
  taxPct: z.coerce.number().min(0).max(30),
  taxLabel: z.string().trim().min(1).max(40),
  taxLabelFr: z.string().trim().max(40).default(""),
  deliveryFee: z.string(),
  interacEmail: z.string().email(),
});

export async function saveOrdersAction(form: FormData) {
  return runAdmin(back("orders"), async (actor) => {
    const d = ordersSchema.parse({ ...Object.fromEntries(form), closedWeekdays: form.getAll("closedWeekdays") });
    const blocked = d.blockedDates.split(/[\s,]+/).filter(Boolean);
    if (blocked.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x))) throw new DomainError("Blocked dates must be YYYY-MM-DD");
    const offsets = [...new Set(d.reminderOffsets.split(/[\s,]+/).filter(Boolean).map(Number))].sort((a, b) => b - a);
    if (!offsets.length || offsets.some((n) => !Number.isInteger(n) || n < 0 || n > 60)) throw new DomainError("Reminder days must be whole numbers like 7, 3, 1");
    const taxBps = Math.round(d.taxPct * 100);
    await save("orders", actor, (s) => {
      const st = s.settings;
      // Changing tax means it must be re-confirmed by the accountant.
      const taxChanged = st.taxBps !== taxBps || st.taxLabel !== d.taxLabel;
      Object.assign(st, {
        defaultLeadTimeDays: d.defaultLeadTimeDays, maxDaysAhead: d.maxDaysAhead, dailyCapacity: d.dailyCapacity, holdMinutes: d.holdMinutes,
        closedWeekdays: d.closedWeekdays, blockedDates: blocked, defaultDepositBps: Math.round(d.depositPct * 100),
        depositDueDaysAfterAcceptance: d.depositDueDaysAfterAcceptance, balanceDueDaysBefore: d.balanceDueDaysBefore,
        quoteValidityDays: d.quoteValidityDays, reminderOffsetsDays: offsets, taxBps, taxLabel: d.taxLabel,
        deliveryFeeCents: dollarsToCents(d.deliveryFee), deliveryEnabled: on(form, "deliveryEnabled"), interacEmail: d.interacEmail,
        taxValidated: taxChanged ? false : on(form, "taxValidated"),
      });
      st.fr = { ...st.fr, taxLabel: d.taxLabelFr || undefined };
    });
  }, "Order and payment rules saved. They apply to new orders and quotes; issued documents keep their original figures.");
}

const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colours must be hex like #8E4A52");
const brandSchema = z.object({ rose: HEX, roseDeep: HEX, shell: HEX, ink: HEX, bone: HEX, sage: HEX, chocolate: HEX, brass: HEX });

export async function saveBrandAction(form: FormData) {
  return runAdmin(back("brand"), async (actor) => {
    const colors = brandSchema.parse(Object.fromEntries(form));
    await save("brand", actor, (s) => void (s.settings.brand.colors = colors));
  }, "Brand colours saved");
}

const EVENTS: NotificationEvent[] = ["orderReceived", "quoteSent", "paymentReceived", "orderReady", "paymentReminder", "ownerNewRequest"];
const notifySchema = z.object({
  ownerNotifyEmail: z.string().email().or(z.literal("")),
  googleReviewUrl: z.string().url().or(z.literal("")),
});

export async function saveNotificationsAction(form: FormData) {
  return runAdmin(back("notifications"), async (actor) => {
    const d = notifySchema.parse(Object.fromEntries(form));
    const channels = (["email", "whatsapp"] as const).filter((c) => on(form, `reminder_${c}`));
    if (!channels.length) throw new DomainError("Choose at least one reminder channel.");
    await save("notifications", actor, (s) => {
      s.settings.notifications = Object.fromEntries(EVENTS.map((e) => [e, { email: on(form, `${e}_email`), whatsapp: on(form, `${e}_whatsapp`) }])) as typeof s.settings.notifications;
      Object.assign(s.settings, { ownerNotifyEmail: d.ownerNotifyEmail, reminderChannels: channels, googleReviewUrl: d.googleReviewUrl });
    });
  }, "Notification settings saved");
}

type TemplateKey = WhatsappTemplateKey;
const examples = (form: FormData, l: string) => [1, 2, 3, 4, 5].map((n) => String(form.get(`${l}_ex${n}`) ?? "")).filter((v, i, all) => v.trim() || all.slice(i + 1).some((x) => x.trim()));
const templateSchema = z.object({ name: z.string().trim().min(1).max(512), label: z.string().max(80).optional(), en_body: z.string().max(1024), fr_body: z.string().max(1024) });
const checkKey = (key: string): TemplateKey => {
  if (!isSystemKey(key as TemplateKey) && !isCustomKey(key)) throw new DomainError("Unknown template.");
  return key as TemplateKey;
};
const templateEdit = (form: FormData) => {
  const d = templateSchema.parse(Object.fromEntries(form));
  return { name: d.name, label: d.label, languages: { en: { body: d.en_body, examples: examples(form, "en") }, fr: { body: d.fr_body, examples: examples(form, "fr") } } };
};

/** A new marketing template of the owner's own (promotions, announcements), saved as a draft. */
export async function createWhatsappTemplateAction(form: FormData) {
  return runAdmin("/admin/whatsapp-templates", async (actor) => createCustomTemplate(await storeFor({ whatsappTemplates: true }), templateEdit(form), actor), "Template created as a draft. Submit it to Meta when ready.");
}

export async function deleteWhatsappTemplateAction(key: TemplateKey) {
  return runAdmin("/admin/whatsapp-templates", async (actor) => deleteCustomTemplate(await storeFor({ whatsappTemplates: true, allCampaigns: true }), checkKey(key), actor), "Template deleted");
}

/** Name and EN/FR texts. The name is mirrored into settings.whatsappTemplates (read by the senders). */
export async function saveWhatsappTemplateAction(key: TemplateKey, form: FormData) {
  return runAdmin("/admin/whatsapp-templates", async (actor) => {
    await saveTemplate(await storeFor({ whatsappTemplates: true }), checkKey(key), templateEdit(form), actor);
  }, "Template saved");
}

/** Explicit owner click only. In mock mode nothing leaves the app. */
export async function submitWhatsappTemplateAction(key: TemplateKey) {
  return runAdmin("/admin/whatsapp-templates", async (actor) => submitTemplate(await storeFor({ whatsappTemplates: true }), await getWhatsAppTemplateManager(), checkKey(key), actor), "Template submitted for review");
}

export async function refreshWhatsappTemplateAction(key: TemplateKey) {
  return runAdmin("/admin/whatsapp-templates", async (actor) => refreshTemplateStatus(await storeFor({ whatsappTemplates: true }), await getWhatsAppTemplateManager(), checkKey(key), actor), "Template status updated");
}

export async function saveAiAction(form: FormData) {
  return runAdmin(back("ai"), async (actor) => {
    const ai = aiSettingsSchema.parse({
      model: form.get("model"), instructions: form.get("instructions") ?? "", businessFacts: form.get("businessFacts") ?? "",
      enabled: on(form, "enabled"), maxStepsPerReply: form.get("maxStepsPerReply"), maxRepliesPerConversationPerDay: form.get("maxRepliesPerConversationPerDay"),
    });
    await save("ai", actor, (s) => {
      s.settings.ai = ai;
      s.settings.whatsappAutoReplyEnabled = on(form, "whatsappAutoReplyEnabled");
    });
  }, "Assistant settings saved");
}

/** Stores a provider credential encrypted at rest. The value is never shown again or logged. */
export async function saveCredentialAction(provider: StoredCredential["provider"], form: FormData) {
  return runAdmin(back("integrations"), async (actor) => {
    const master = env().ENCRYPTION_MASTER_KEY;
    if (!master) throw new DomainError("Set ENCRYPTION_MASTER_KEY in the deployment environment before storing credentials here.");
    const names = CREDENTIAL_FIELDS[provider] as readonly string[];
    const entries = names.map((n) => [n, String(form.get(n) ?? "").trim()] as const).filter(([, v]) => v);
    if (!entries.length) throw new DomainError("Enter at least one value to save.");
    await (await storeFor({ credentials: true })).tx((s) => entries.forEach(([n, v]) => setCredential(s, provider, n, v, master, actor)));
  }, "Saved and encrypted. Values are masked from now on.");
}

/** One real email through Resend, only to the signed-in admin's own address (never a customer). */
export async function sendTestEmailAction() {
  return runAdmin(back("integrations"), async (actor) => {
    const me = await getAdmin();
    const to = me?.email ?? "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new DomainError("Your admin account has no email address.");
    if (!rateLimit(`test-email:${to}`, 3, 10 * 60_000)) throw new DomainError("Too many test emails. Please wait a few minutes.");
    const sender = await getOwnerTestEmailSender();
    if (!sender) throw new DomainError("Resend is not configured (RESEND_API_KEY and EMAIL_FROM).");
    try {
      const footer = (await storeFor({})).read((s) => footerFrom(s.settings));
      await sender.send({ to, ...testEmail(await requestLocale(), footer) });
    } catch (e) {
      throw new DomainError(`Resend: ${e instanceof Error ? e.message.slice(0, 160) : "send failed"}`);
    }
    await (await storeFor({})).tx((s) => audit(s, actor, "integration.test_email", "resend", { to }));
    return to;
  }, (to) => `Test email sent to ${String(to)}. Check your inbox (and spam folder).`);
}

/** Read-only connection test: never sends a message or creates a charge. */
export async function testConnectionAction(provider: StoredCredential["provider"]) {
  return runAdmin(back("integrations"), async () => {
    const result = await providerHealthChecks[provider]();
    if (!result.ok) throw new DomainError(`${provider}: ${result.detail}`);
    return result.detail;
  }, (r) => `Connection OK: ${String(r)}`);
}

/**
 * Finishes Meta Embedded Signup ("Connect WhatsApp"): the browser hands over Meta's one-time code
 * and the account ids; the server exchanges the code, subscribes the webhooks to this site and,
 * for a number kept in the WhatsApp Business app, asks Meta for the contacts and history.
 */
export async function connectWhatsAppAction(form: FormData) {
  return runAdmin(back("integrations"), async (actor) => {
    const master = env().ENCRYPTION_MASTER_KEY;
    if (!master) throw new DomainError("Set ENCRYPTION_MASTER_KEY in the deployment environment before connecting WhatsApp.");
    if (!rateLimit(`whatsapp-connect:${actor}`, 5, 10 * 60_000)) throw new DomainError("Too many attempts. Please wait a few minutes.");
    const input = parseSignupResult({ code: form.get("code"), wabaId: form.get("wabaId"), phoneNumberId: form.get("phoneNumberId"), event: form.get("event") });
    const api = await getMetaOnboardingApi();
    if (!api) throw new DomainError("Save META_APP_ID and META_APP_SECRET first.");
    try {
      return await connectWhatsApp(await storeFor({ credentials: true }), api, input, { appUrl: env().APP_URL, master, actor });
    } catch (e) {
      if (e instanceof DomainError) throw e;
      throw new DomainError(e instanceof Error ? e.message.slice(0, 240) : "Meta did not accept the connection.");
    }
  }, (c) => {
    const conn = c as { coexistence: boolean; contactSync: { requestId: string | null } | null; historySync: { requestId: string | null } | null };
    if (!conn.coexistence) return "WhatsApp connected.";
    return conn.contactSync?.requestId && conn.historySync?.requestId
      ? "WhatsApp connected. Contacts and history are being imported."
      : "WhatsApp connected, but the import could not be requested. Use “Import contacts and history” within 24 hours.";
  });
}

/** Retries the contact/history import requests that failed (Meta allows each once, within 24 h). */
export async function syncWhatsAppAction() {
  return runAdmin(back("integrations"), async (actor) => {
    const api = await getMetaOnboardingApi();
    const token = await credential("META_ACCESS_TOKEN");
    if (!api || !token) throw new DomainError("WhatsApp is not connected.");
    const r = await requestCoexistenceSync(await storeFor({}), api, token, actor);
    if (!r.contactSync.requestId || !r.historySync.requestId) throw new DomainError(`Meta refused the import: ${r.historySync.error ?? r.contactSync.error ?? "unknown"}`);
  }, "Contacts and history are being imported.");
}

export async function resetDemoAction() {
  return runAdmin(back("business"), async (actor) => {
    if (env().APP_MODE !== "mock") throw new DomainError("Reset is only available in mock mode.");
    getStore().reset(seedState()); // demo JSON store only (refused above outside mock mode)
    await getStore().tx((s) => audit(s, actor, "demo.reset", "store", {}));
  }, "Demo data reset", [CATALOGUE_TAG]);
}
