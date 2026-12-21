import type { DbState, Contact } from "@/lib/db/types";
import type { ContactsRepo } from "@/lib/db/repos/types";
import type { Channel } from "@/lib/domain/consent";
import { normalizeCanadianPhone, normalizeEmail, normalizePhone } from "@/lib/domain/phone";
import { DomainError, newId } from "./common";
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
export function previewContactImport(s: Pick<Readonly<DbState>, "contacts">, csv: string): ImportRow[] {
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
    // Imports follow the forms: Canadian numbers only (+1, 10 digits).
    const normalizedPhone = phone ? normalizeCanadianPhone(phone) : null;
    const whatsappRaw = idx("whatsapp") >= 0 ? (cols[idx("whatsapp")] ?? "") : "";
    const normalizedWhatsapp = whatsappRaw ? normalizeCanadianPhone(whatsappRaw) : normalizedPhone;
    const lang = (cols[idx("language")] ?? "").toLowerCase();
    const locale: Locale = lang === "fr" || lang.startsWith("fr") || lang === "français" || lang === "francais" ? "fr" : "en";
    const row: ImportRow = { line: i + 2, name, phone, email, status: "new", normalizedPhone, normalizedWhatsapp, matchContactId: null, locale };
    if (phone && !normalizedPhone) return { ...row, status: "invalid", reason: "Enter a Canadian phone number (10 digits)." };
    if (!name || (!normalizedPhone && !email)) return { ...row, status: "invalid", reason: "Needs a name and a valid phone or email" };
    if (whatsappRaw && !normalizedWhatsapp) return { ...row, status: "invalid", reason: "Enter a valid Canadian WhatsApp number (10 digits)." };
    const key = normalizedPhone ?? email;
    if (seen.has(key)) return { ...row, status: "duplicate_in_file" };
    seen.add(key);
    const match = findContact(s as DbState, normalizedPhone, email || null, normalizedWhatsapp);
    if (match) return { ...row, status: "duplicate_existing", matchContactId: match.id };
    return row;
  });
}

export function contactsToCsv(s: Pick<Readonly<DbState>, "contacts">): string {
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
export async function commitContactImport(repo: ContactsRepo, csv: string, tags: string[], actor: string) {
  // The preview is recomputed against current contacts, so only rows that are still "new" go in.
  const rows = previewContactImport({ contacts: await repo.listContacts() }, csv).filter((r) => r.status === "new");
  const now = new Date().toISOString();
  const fresh: Contact[] = rows.map((r) => ({ id: newId("con"), name: r.name, phoneE164: r.normalizedPhone, whatsappE164: r.normalizedWhatsapp, email: r.email || null, tags: [...tags], createdAt: now, preferredLocale: r.locale }));
  await repo.insertContacts(fresh, { actor, action: "contacts.import", target: "contacts", meta: { inserted: fresh.length } });
  return fresh.length;
}

export const parseTags = (raw: string) =>
  [...new Set(raw.split(/[,\s]+/).map((t) => t.trim().toLowerCase()).filter((t) => /^[a-z0-9-]{1,30}$/.test(t)))].slice(0, 20);

export async function setContactTags(repo: ContactsRepo, contactId: string, tags: string[], actor: string) {
  const c = await repo.getContact(contactId);
  if (!c) throw new DomainError("Contact not found", "not_found");
  await repo.updateContact({ ...c, tags }, { actor, action: "contact.tags", target: c.id, meta: { count: tags.length } });
}

/** Owner edits a contact's numbers. The WhatsApp number is where every WhatsApp send goes. */
export async function setContactNumbers(repo: ContactsRepo, contactId: string, input: { phone: string; whatsapp?: string }, actor: string) {
  const c = await repo.getContact(contactId);
  if (!c) throw new DomainError("Contact not found", "not_found");
  const phoneE164 = normalizePhone(input.phone);
  if (!phoneE164) throw new DomainError("Enter a valid phone number.");
  const whatsappE164 = input.whatsapp ? normalizePhone(input.whatsapp) : null;
  if (input.whatsapp && !whatsappE164) throw new DomainError("Enter a valid WhatsApp number.");
  // Friendly message first; the database unique index is the final guard against a race.
  if (whatsappE164 && (await repo.listContacts()).some((x) => x.id !== c.id && x.whatsappE164 === whatsappE164)) throw new DomainError("Another contact already uses this WhatsApp number.");
  await repo.updateContact({ ...c, phoneE164, whatsappE164 }, { actor, action: "contact.numbers", target: c.id, meta: { whatsapp: !!whatsappE164 } });
}

export type ConsentInfo = { granted: boolean; at: string | null; source: string | null };
export type ContactListParams = { q?: string; tag?: string; lang?: string; email?: string; whatsapp?: string; sort?: string; page?: number; pageSize?: number };
export type ContactRow = { contact: Contact; email: ConsentInfo; whatsapp: ConsentInfo; orders: number; conversationId: string | null };

const SORTS = ["name", "-name", "created", "-created", "orders", "-orders"] as const;
export type ContactSort = (typeof SORTS)[number];

/** Marketing consent on a channel: latest event, unless suppressed (STOP / unsubscribe). */
export function consentInfo(s: Pick<Readonly<DbState>, "consentEvents" | "suppressions">, contactId: string, channel: Channel): ConsentInfo {
  const last = s.consentEvents.filter((e) => e.contactId === contactId && e.channel === channel).at(-1);
  const suppressed = s.suppressions.some((x) => x.contactId === contactId && x.channel === channel);
  return last?.status === "granted" && !suppressed ? { granted: true, at: last.at, source: last.source } : { granted: false, at: null, source: null };
}

/**
 * Server-side list for the contacts table: search (name, email, phone, WhatsApp, tag), filters
 * (tag, language, consent per channel), sort and pages of 20. Unknown values are ignored.
 */
export type ContactListSource = Pick<Readonly<DbState>, "contacts" | "consentEvents" | "suppressions" | "orders" | "conversations">;
export function listContacts(s: ContactListSource, p: ContactListParams = {}) {
  const q = (p.q ?? "").toLowerCase().trim();
  const digits = q.replace(/\D/g, "");
  const yesNo = (v?: string) => (v === "yes" ? true : v === "no" ? false : undefined);
  const wantEmail = yesNo(p.email);
  const wantWa = yesNo(p.whatsapp);
  let rows: ContactRow[] = s.contacts.map((c) => ({
    contact: c,
    email: consentInfo(s, c.id, "email"),
    whatsapp: consentInfo(s, c.id, "whatsapp"),
    orders: s.orders.filter((o) => o.contactId === c.id).length,
    conversationId: s.conversations.find((x) => x.contactId === c.id)?.id ?? null,
  }));
  rows = rows.filter(({ contact: c, email, whatsapp }) => {
    if (q) {
      const text = `${c.name} ${c.email ?? ""} ${c.tags.join(" ")}`.toLowerCase();
      const numbers = `${c.phoneE164 ?? ""} ${c.whatsappE164 ?? ""}`.replace(/\D/g, "");
      if (!text.includes(q) && !(digits.length >= 3 && numbers.includes(digits))) return false;
    }
    if (p.tag && !c.tags.includes(p.tag)) return false;
    if ((p.lang === "en" || p.lang === "fr") && (c.preferredLocale ?? "en") !== p.lang) return false;
    if (wantEmail !== undefined && email.granted !== wantEmail) return false;
    if (wantWa !== undefined && whatsapp.granted !== wantWa) return false;
    return true;
  });
  const sort: ContactSort = (SORTS as readonly string[]).includes(p.sort ?? "") ? (p.sort as ContactSort) : "-created";
  const dir = sort.startsWith("-") ? -1 : 1;
  const key = sort.replace("-", "");
  rows.sort((a, b) => {
    const v = key === "name" ? a.contact.name.localeCompare(b.contact.name, "fr") : key === "orders" ? a.orders - b.orders : a.contact.createdAt.localeCompare(b.contact.createdAt);
    return v * dir || a.contact.id.localeCompare(b.contact.id);
  });
  const pageSize = p.pageSize ?? 20;
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(p.page ?? 1)), pages);
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total, page, pages, pageSize, sort, tags: [...new Set(s.contacts.flatMap((c) => c.tags))].sort() };
}
