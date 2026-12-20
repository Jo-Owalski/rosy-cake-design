import type { DbState, StoredCredential } from "@/lib/db/types";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/security/crypto";
import { audit } from "./common";

export const CREDENTIAL_FIELDS = {
  stripe: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  resend: ["RESEND_API_KEY", "EMAIL_FROM"],
  meta: ["META_ACCESS_TOKEN", "META_PHONE_NUMBER_ID", "META_WABA_ID", "META_APP_SECRET", "META_VERIFY_TOKEN"],
  ai_gateway: ["AI_GATEWAY_API_KEY"],
} as const satisfies Record<StoredCredential["provider"], readonly string[]>;

/** Encrypt and store (rotate) a credential. Only metadata is audited, never the value. */
export function setCredential(s: DbState, provider: StoredCredential["provider"], name: string, value: string, master: string, actor: string) {
  if (!(CREDENTIAL_FIELDS[provider] as readonly string[]).includes(name)) throw new Error("Unknown credential");
  const trimmed = value.trim();
  if (trimmed.length < 4 || trimmed.length > 4096) throw new Error("Credential value looks invalid");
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
