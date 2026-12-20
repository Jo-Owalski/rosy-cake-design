import "server-only";
import { env, liveSendsAllowed } from "@/lib/config/env";
import { getStore } from "@/lib/db";
import { newId } from "@/lib/services/common";
import { mockPaymentProvider } from "./payments/mock";
import { stripePaymentProvider } from "./payments/stripe";
import type { PaymentProvider } from "./payments/types";
import { mockEmailProvider, resendEmailProvider, type EmailProvider } from "./email";

/**
 * Live adapters are used only when APP_MODE=live AND LIVE_SENDS_ENABLED=true AND credentials
 * exist. Everything else falls back to mocks that write to the outbox and never call out.
 * Credentials will move to the encrypted credential store (lib/security/crypto.ts) — see TASKS.md.
 */
export function getPaymentProvider(): PaymentProvider {
  const e = env();
  if (liveSendsAllowed() && process.env.STRIPE_SECRET_KEY) return stripePaymentProvider(process.env.STRIPE_SECRET_KEY);
  return mockPaymentProvider(e.MOCK_WEBHOOK_SECRET, e.APP_URL);
}

export function getEmailProvider(): EmailProvider {
  if (liveSendsAllowed() && process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    return resendEmailProvider(process.env.RESEND_API_KEY, process.env.EMAIL_FROM);
  }
  return mockEmailProvider(async (msg) => {
    const id = newId("mockmail");
    await getStore().tx((s) => {
      s.outbox.push({ id, channel: "email", to: msg.to, subject: msg.subject, body: msg.body, purpose: "transactional", provider: "mock", providerMessageId: id, status: "sent", createdAt: new Date().toISOString() });
    });
    return id;
  });
}
