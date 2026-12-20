import type { DbState, Contact } from "@/lib/db/types";
import type { Store } from "@/lib/db/store";
import type { Channel } from "@/lib/domain/consent";
import { normalizeEmail, normalizePhone } from "@/lib/domain/phone";
import { audit, DomainError, newId } from "./common";
import type { Locale } from "@/lib/i18n/config";

/**
 * Match on the WhatsApp number, then the phone (either number may be stored in either field),
 * then email. Never merge two existing contacts silently.
 */
export function findContact(s: DbState, phoneE164: string | null, email: string | null, whatsappE164: string | null = null): Contact | undefined {
  const byNumber = (n: string | null) => (n ? s.contacts.find((c) => c.whatsappE164 === n) ?? s.contacts.find((c) => c.phoneE164 === n) : undefined);
  return byNumber(whatsappE164) ?? byNumber(phoneE164) ?? (email ? s.contacts.find((c) => c.email === email) : undefined);
}

/**
 * `whatsapp` is the number the customer gave for WhatsApp in this request (forms pass the phone
 * when "same as my phone" is ticked). Numbers already on file are kept; the WhatsApp number is
 * updated only when the customer provided one in this request.
 */
export function upsertContact(s: DbState, input: { name: string; phone?: string; whatsapp?: string; email?: string; locale?: Locale }): Contact {
  const phoneE164 = input.phone ? normalizePhone(input.phone) : null;
  if (input.phone && !phoneE164) throw new DomainError("Enter a valid phone number.");
  const whatsappE164 = input.whatsapp ? normalizePhone(input.whatsapp) : null;
  if (input.whatsapp && !whatsappE164) throw new DomainError("Enter a valid WhatsApp number.");
  const email = input.email ? normalizeEmail(input.email) : null;
  if (!phoneE164 && !email) throw new DomainError("Give us a phone number or an email so we can reach you.");
  const existing = findContact(s, phoneE164, email, whatsappE164);
  if (existing) {
    existing.phoneE164 ??= phoneE164;
    if (whatsappE164) existing.whatsappE164 = whatsappE164;
    else existing.whatsappE164 ??= null;
    existing.email ??= email;
    // The language of the customer's latest website interaction becomes their preference.
    if (input.locale) existing.preferredLocale = input.locale;
    return existing;
  }
  const contact: Contact = { id: newId("con"), name: input.name.trim(), phoneE164, whatsappE164, email, tags: [], createdAt: new Date().toISOString(), preferredLocale: input.locale ?? "en" };
  s.contacts.push(contact);
  return contact;
}

export function recordConsent(s: DbState, contactId: string, channel: Channel, granted: boolean, source: string, evidence: string) {
  s.consentEvents.push({ contactId, channel, status: granted ? "granted" : "revoked", source, evidence, at: new Date().toISOString() });
  if (!granted && !s.suppressions.some((x) => x.contactId === contactId && x.channel === channel)) {
    s.suppressions.push({ contactId, channel, at: new Date().toISOString() });
  }
}

export interface ImportRow {
  line: number;
  name: string;
  phone: string;
  email: string;
  status: "new" | "duplicate_existing" | "duplicate_in_file" | "invalid";
  normalizedPhone: string | null;
  /** Optional "whatsapp" column; defaults to the phone. */
  normalizedWhatsapp: string | null;
  matchContactId: string | null;
  /** Optional "language" column: en or fr. Anything else falls back to English. */
  locale: Locale;
  reason?: string;
}

/** Preview only: nothing is written. Marketing consent is never imported implicitly. */
export function previewContactImport(s: Readonly<DbState>, csv: string): ImportRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const idx = (k: string) => header.indexOf(k);
  const seen = new Set<string>();
  return lines.slice(1).map((raw, i) => {
    const cols = raw.split(",").map((c) => c.trim());
    const name = cols[idx("name")] ?? "";
    const phone = cols[idx("phone")] ?? "";
    const email = (cols[idx("email")] ?? "").toLowerCase();
    const normalizedPhone = phone ? normalizePhone(phone) : null;
    const whatsappRaw = idx("whatsapp") >= 0 ? (cols[idx("whatsapp")] ?? "") : "";
    const normalizedWhatsapp = whatsappRaw ? normalizePhone(whatsappRaw) : normalizedPhone;
    const lang = (cols[idx("language")] ?? "").toLowerCase();
    const locale: Locale = lang === "fr" || lang.startsWith("fr") || lang === "français" || lang === "francais" ? "fr" : "en";
    const row: ImportRow = { line: i + 2, name, phone, email, status: "new", normalizedPhone, normalizedWhatsapp, matchContactId: null, locale };
    if (!name || (!normalizedPhone && !email)) return { ...row, status: "invalid", reason: "Needs a name and a valid phone or email" };
    if (whatsappRaw && !normalizedWhatsapp) return { ...row, status: "invalid", reason: "Invalid WhatsApp number" };
    const key = normalizedPhone ?? email;
    if (seen.has(key)) return { ...row, status: "duplicate_in_file" };
    seen.add(key);
    const match = findContact(s as DbState, normalizedPhone, email || null, normalizedWhatsapp);
    if (match) return { ...row, status: "duplicate_existing", matchContactId: match.id };
    return row;
  });
}

export function contactsToCsv(s: Readonly<DbState>): string {
  // Neutralise spreadsheet formulas (CSV injection), then quote when needed.
  const esc = (raw: string) => {
    const v = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const rows = s.contacts.map((c) => [c.name, c.phoneE164 ?? "", c.whatsappE164 ?? "", c.email ?? "", c.tags.join(" "), c.preferredLocale ?? "en"].map(esc).join(","));
  return ["name,phone,whatsapp,email,tags,language", ...rows].join("\n");
}

/**
 * Commit an import the owner previewed. The preview is recomputed inside the transaction,
 * so only rows that are still "new" are inserted. Tags are applied; marketing consent is not.
 */
export async function commitContactImport(store: Store, csv: string, tags: string[], actor: string) {
  return store.tx((s) => {
    const rows = previewContactImport(s, csv).filter((r) => r.status === "new");
    for (const r of rows)
      s.contacts.push({ id: newId("con"), name: r.name, phoneE164: r.normalizedPhone, whatsappE164: r.normalizedWhatsapp, email: r.email || null, tags: [...tags], createdAt: new Date().toISOString(), preferredLocale: r.locale });
    audit(s, actor, "contacts.import", "contacts", { inserted: rows.length });
    return rows.length;
  });
}

export const parseTags = (raw: string) =>
  [...new Set(raw.split(/[,\s]+/).map((t) => t.trim().toLowerCase()).filter((t) => /^[a-z0-9-]{1,30}$/.test(t)))].slice(0, 20);

export async function setContactTags(store: Store, contactId: string, tags: string[], actor: string) {
  return store.tx((s) => {
    const c = s.contacts.find((x) => x.id === contactId);
    if (!c) throw new DomainError("Contact not found", "not_found");
    c.tags = tags;
    audit(s, actor, "contact.tags", c.id, { count: tags.length });
  });
}

/** Owner edits a contact's numbers. The WhatsApp number is where every WhatsApp send goes. */
export async function setContactNumbers(store: Store, contactId: string, input: { phone: string; whatsapp?: string }, actor: string) {
  return store.tx((s) => {
    const c = s.contacts.find((x) => x.id === contactId);
    if (!c) throw new DomainError("Contact not found", "not_found");
    const phoneE164 = normalizePhone(input.phone);
    if (!phoneE164) throw new DomainError("Enter a valid phone number.");
    const whatsappE164 = input.whatsapp ? normalizePhone(input.whatsapp) : null;
    if (input.whatsapp && !whatsappE164) throw new DomainError("Enter a valid WhatsApp number.");
    if (whatsappE164 && s.contacts.some((x) => x.id !== c.id && x.whatsappE164 === whatsappE164)) throw new DomainError("Another contact already uses this WhatsApp number.");
    c.phoneE164 = phoneE164;
    c.whatsappE164 = whatsappE164;
    audit(s, actor, "contact.numbers", c.id, { whatsapp: !!whatsappE164 });
  });
}
