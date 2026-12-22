import type { DbState, StoredCredential } from "@/lib/db/types";
import { DomainError } from "./common";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/security/crypto";
import { audit } from "./common";

export const CREDENTIAL_FIELDS = {
  stripe: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  resend: ["RESEND_API_KEY", "EMAIL_FROM"],
  meta: ["META_APP_ID", "META_ES_CONFIG_ID", "META_APP_SECRET", "META_ACCESS_TOKEN", "META_PHONE_NUMBER_ID", "META_WABA_ID", "META_VERIFY_TOKEN"],
  ai_gateway: ["AI_GATEWAY_API_KEY"],
} as const satisfies Record<StoredCredential["provider"], readonly string[]>;

/** Settings that are not secret: shown in clear in the dashboard so the owner can check them. */
export const PUBLIC_CREDENTIAL_FIELDS: readonly string[] = ["EMAIL_FROM", "META_APP_ID", "META_ES_CONFIG_ID", "META_PHONE_NUMBER_ID", "META_WABA_ID"];

/** Encrypt and store (rotate) a credential. Only metadata is audited, never the value. */
export function setCredential(s: DbState, provider: StoredCredential["provider"], name: string, value: string, master: string, actor: string) {
  if (!(CREDENTIAL_FIELDS[provider] as readonly string[]).includes(name)) throw new Error("Unknown credential");
  const trimmed = value.trim();
  if (trimmed.length < 4 || trimmed.length > 4096) throw new Error("Credential value looks invalid");
  // Sender: "Name <address@domain>" or "address@domain".
  if (name === "EMAIL_FROM" && !/^(?:[^<>@]{1,80} <[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/.test(trimmed))
    throw new DomainError("Enter the sender as Name <address@domain>, e.g. Rosy Cake Design <bonjour@rosycake.com>.", "invalid", "EMAIL_FROM");
  if (["META_PHONE_NUMBER_ID", "META_WABA_ID", "META_APP_ID", "META_ES_CONFIG_ID"].includes(name) && !/^\d{6,30}$/.test(trimmed))
    throw new DomainError("This Meta id is a number (digits only).", "invalid", name);
  const entry: StoredCredential = {
    provider,
    name,
    ciphertext: encryptSecret(trimmed, master, 1, `${provider}:${name}`),
    keyVersion: 1,
    last4: maskSecret(trimmed),
    rotatedAt: new Date().toISOString(),
  };
  s.credentials = s.credentials.filter((c) => !(c.provider === provider && c.name === name));
  s.credentials.push(entry);
  audit(s, actor, "credential.rotate", `${provider}:${name}`, { keyVersion: 1 });
}

export function readCredential(s: Readonly<DbState>, name: string, master: string | undefined): string | undefined {
  const entry = s.credentials.find((c) => c.name === name);
  if (entry && master) {
    try {
      return decryptSecret(entry.ciphertext, { [entry.keyVersion]: master }, `${entry.provider}:${entry.name}`);
    } catch {
      return undefined;
    }
  }
  return process.env[name] || undefined; // deployment fallback
}
