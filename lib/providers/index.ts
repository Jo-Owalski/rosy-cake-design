import "server-only";
import { env, liveSendsAllowed } from "@/lib/config/env";
import { storeFor } from "@/lib/db/repos";
import { newId } from "@/lib/services/common";
import { readCredential } from "@/lib/services/credentials";
import { mockPaymentProvider } from "./payments/mock";
import { isStripeTestKey, stripePaymentProvider } from "./payments/stripe";
import type { PaymentProvider } from "./payments/types";
import { formatSender, mockEmailProvider, resendEmailProvider, type EmailProvider } from "./email";
import { mockTemplateManager, mockWhatsAppProvider, type WhatsAppProvider, type WhatsAppTemplateManager } from "./whatsapp";
import { metaTemplateManager, metaWhatsAppProvider } from "./whatsapp-meta";
import { metaOnboardingApi, type MetaOnboardingApi } from "./whatsapp-onboarding";

/**
 * Provider selection. A live adapter is used only when APP_MODE=live AND
 * LIVE_SENDS_ENABLED=true AND its credentials exist (encrypted store, then env).
 * Everything else uses mocks that record to the outbox and never call out.
 */
export const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v26.0";

/**
 * Meta Embedded Signup follow-up calls ("Connect WhatsApp"). Needs the Tech Provider app id and secret.
 * Used only on an owner click; not gated by LIVE_SENDS_ENABLED because it sends no message.
 */
export async function getMetaOnboardingApi(): Promise<MetaOnboardingApi | null> {
  const credential = await credentialReader();
  const appId = credential("META_APP_ID");
  const appSecret = credential("META_APP_SECRET");
  return appId && appSecret ? metaOnboardingApi({ appId, appSecret, graphVersion: META_GRAPH_VERSION }) : null;
}

/** Reads stored credentials once (encrypted table, then env fallback inside readCredential). */
async function credentialReader(): Promise<((name: string) => string | undefined) & { brandName: string }> {
  const store = await storeFor({ credentials: true });
  const master = env().ENCRYPTION_MASTER_KEY;
  const read = (name: string) => store.read((s) => readCredential(s, name, master));
  return Object.assign(read, { brandName: store.read((s) => s.settings?.brand?.name) || "Rosy Cake Design" });
}

export async function credential(name: string): Promise<string | undefined> {
  return (await credentialReader())(name);
}

async function recordOutbox(channel: "email" | "whatsapp", to: string, subject: string | null, body: string, purpose: "transactional" | "marketing") {
  const id = newId(channel === "email" ? "mockmail" : "wamid.mock");
  await (await storeFor({})).tx((s) => {
    s.outbox.push({ id, channel, to, subject, body, purpose, provider: "mock", providerMessageId: id, status: "sent", createdAt: new Date().toISOString() });
  });
  return id;
}

export async function getPaymentProvider(): Promise<PaymentProvider> {
  const credential = await credentialReader();
  const key = credential("STRIPE_SECRET_KEY");
  // Live keys need LIVE_SENDS_ENABLED; test keys (sk_test_) can be used in live mode before that.
  if (key && (liveSendsAllowed() || (env().APP_MODE === "live" && isStripeTestKey(key)))) return stripePaymentProvider(key);
  return mockPaymentProvider(env().MOCK_WEBHOOK_SECRET, env().APP_URL);
}

export async function getEmailProvider(purpose: "transactional" | "marketing" = "transactional"): Promise<EmailProvider> {
  const credential = await credentialReader();
  const key = credential("RESEND_API_KEY");
  const from = credential("EMAIL_FROM");
  if (liveSendsAllowed() && key && from) return resendEmailProvider(key, formatSender(from, credential.brandName));
  return mockEmailProvider((msg) => recordOutbox("email", msg.to, msg.subject, msg.body, purpose));
}

/**
 * Real Resend sender for the owner's own test email only (Admin → Integrations), allowed even
 * while LIVE_SENDS_ENABLED=false: it never writes to customers. null when Resend is not set up.
 */
export async function getOwnerTestEmailSender(): Promise<EmailProvider | null> {
  const credential = await credentialReader();
  const key = credential("RESEND_API_KEY");
  const from = credential("EMAIL_FROM");
  return key && from ? resendEmailProvider(key, formatSender(from, credential.brandName)) : null;
}

export async function getWhatsAppProvider(): Promise<WhatsAppProvider> {
  const credential = await credentialReader();
  const token = credential("META_ACCESS_TOKEN");
  const phoneId = credential("META_PHONE_NUMBER_ID");
  if (liveSendsAllowed() && token && phoneId) return metaWhatsAppProvider({ accessToken: token, phoneNumberId: phoneId, graphVersion: META_GRAPH_VERSION });
  return mockWhatsAppProvider((to, body) => recordOutbox("whatsapp", to, null, body, body.startsWith("[marketing") ? "marketing" : "transactional"));
}

export async function providerModes() {
  const credential = await credentialReader();
  const live = liveSendsAllowed();
  return {
    stripe: live && credential("STRIPE_SECRET_KEY") ? "live" : env().APP_MODE === "live" && isStripeTestKey(credential("STRIPE_SECRET_KEY") ?? "") ? "test" : "mock",
    resend: live && credential("RESEND_API_KEY") && credential("EMAIL_FROM") ? "live" : "mock",
    meta: live && credential("META_ACCESS_TOKEN") && credential("META_PHONE_NUMBER_ID") ? "live" : "mock",
    ai: credential("AI_GATEWAY_API_KEY") ? "configured" : "mock",
  } as const;
}

type Health = { ok: boolean; detail: string };
const missing = (what: string): Health => ({ ok: false, detail: `${what} not configured` });
const errText = (e: unknown) => (e instanceof Error ? e.message.slice(0, 160) : "request failed");

/**
 * Read-only connection tests for Admin → Settings → Integrations. They call the real
 * provider when credentials exist (even in mock mode) but never send, charge or write.
 */
export const providerHealthChecks: Record<"stripe" | "resend" | "meta" | "ai_gateway" | "webpush", () => Promise<Health>> = {
  async webpush() {
    const pub = await credential("VAPID_PUBLIC_KEY");
    return pub ? { ok: true, detail: "Notification keys present" } : missing("VAPID keys");
  },
  async stripe() {
    const key = await credential("STRIPE_SECRET_KEY");
    if (!key) return missing("STRIPE_SECRET_KEY");
    try {
      const { default: Stripe } = await import("stripe");
      const b = await new Stripe(key).balance.retrieve();
      return { ok: true, detail: `account reachable (${b.livemode ? "live" : "test"} mode)` };
    } catch (e) {
      return { ok: false, detail: errText(e) };
    }
  },
  async resend() {
    const key = await credential("RESEND_API_KEY");
    if (!key) return missing("RESEND_API_KEY");
    try {
      const { Resend } = await import("resend");
      const { error } = await new Resend(key).domains.list();
      return error ? { ok: false, detail: error.message } : { ok: true, detail: "API key accepted" };
    } catch (e) {
      return { ok: false, detail: errText(e) };
    }
  },
  async meta() {
    const token = await credential("META_ACCESS_TOKEN");
    const phoneId = await credential("META_PHONE_NUMBER_ID");
    if (!token || !phoneId) return missing("META_ACCESS_TOKEN / META_PHONE_NUMBER_ID");
    try {
      return await metaWhatsAppProvider({ accessToken: token, phoneNumberId: phoneId, graphVersion: META_GRAPH_VERSION }).healthCheck();
    } catch (e) {
      return { ok: false, detail: errText(e) };
    }
  },
  async ai_gateway() {
    const key = await credential("AI_GATEWAY_API_KEY");
    if (!key) return missing("AI_GATEWAY_API_KEY");
    try {
      const { createGateway } = await import("ai");
      const { models } = await createGateway({ apiKey: key }).getAvailableModels();
      return { ok: true, detail: `${models.length} models available` };
    } catch (e) {
      return { ok: false, detail: errText(e) };
    }
  },
};

/**
 * WhatsApp template management (submit for review, read status). Live only under the same
 * rule as sending (APP_MODE=live + LIVE_SENDS_ENABLED + credentials, including META_WABA_ID);
 * otherwise the mock, which contacts no one.
 */
export async function getWhatsAppTemplateManager(): Promise<WhatsAppTemplateManager> {
  const credential = await credentialReader();
  const token = credential("META_ACCESS_TOKEN");
  const wabaId = credential("META_WABA_ID");
  if (liveSendsAllowed() && token && wabaId) return metaTemplateManager({ accessToken: token, wabaId, graphVersion: META_GRAPH_VERSION });
  return mockTemplateManager();
}
