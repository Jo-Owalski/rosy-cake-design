import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Authenticated encryption (AES-256-GCM) for provider credentials stored in the database.
 * The master key comes from the deployment environment only. Format: v{n}.{iv}.{tag}.{data}
 */
function deriveKey(master: string): Buffer {
  return createHash("sha256").update(master).digest();
}

export function encryptSecret(plain: string, master: string, keyVersion = 1, aad = "credential"): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(master), iv);
  cipher.setAAD(Buffer.from(aad));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [`v${keyVersion}`, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSecret(blob: string, masters: Record<number, string>, aad = "credential"): string {
  const [v, iv, tag, data] = blob.split(".");
  const master = masters[Number(v?.slice(1))];
  if (!master || !iv || !tag || !data) throw new Error("Unknown key version or malformed secret");
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(master), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

/** Show only the last 4 characters in the UI. */
export function maskSecret(value: string): string {
  return value.length <= 4 ? "••••" : `••••${value.slice(-4)}`;
}
