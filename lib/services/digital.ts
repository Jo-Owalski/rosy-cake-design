import { z } from "zod";
import type { DbState, DigitalProduct, DigitalPurchase } from "@/lib/db/types";
import { applyBps, dollarsToCents } from "@/lib/domain/money";
import { hashToken, newToken } from "@/lib/domain/tokens";
import { audit, DomainError, newId } from "./common";

/**
 * The digital recipe book (one for now, single price, a PDF per language). The sale stays closed
 * until the book is published AND has a file for the buyer's language. Paid only on the payment
 * provider's signed webhook. Download links are opaque tokens (hash stored), expiring and counted.
 */
export const DOWNLOAD_DAYS = 30;
export const MAX_DOWNLOADS = 5;

export function theBook(s: Readonly<DbState>): DigitalProduct | null {
  return (s.digitalProducts ?? [])[0] ?? null;
}

export function bookLanguages(p: DigitalProduct | null): ("en" | "fr")[] {
  if (!p) return [];
  return [...(p.filePathFr ? (["fr"] as const) : []), ...(p.filePathEn ? (["en"] as const) : [])];
}

/** On sale: published, priced, and at least one language file uploaded. */
export function bookOnSale(p: DigitalProduct | null) {
  return Boolean(p && p.published && p.priceCents > 0 && bookLanguages(p).length > 0);
}

const bookInput = z.object({
  title: z.string().trim().min(2, "Give the book a title.").max(120),
  titleFr: z.string().trim().max(120).default(""),
  description: z.string().trim().max(4000).default(""),
  descriptionFr: z.string().trim().max(4000).default(""),
  price: z.string().trim().min(1, "Enter the price."),
  published: z.enum(["on", ""]).default(""),
});

export function saveBook(s: DbState, raw: z.input<typeof bookInput>, actor: string, now = new Date()) {
  const d = bookInput.parse(raw);
  const priceCents = dollarsToCents(d.price);
  if (priceCents <= 0 || priceCents > 100_000) throw new DomainError("Enter a price between $0.01 and $1,000.", "invalid", "price");
  const list = (s.digitalProducts ??= []);
  let p = list[0];
  const fields = { title: d.title, description: d.description, priceCents, published: d.published === "on", fr: { title: d.titleFr || undefined, description: d.descriptionFr || undefined }, updatedAt: now.toISOString() };
  if (p) Object.assign(p, fields);
  else {
    p = { id: newId("dgp"), slug: "recipe-book", coverPath: null, filePathEn: null, filePathFr: null, createdAt: now.toISOString(), ...fields };
    list.push(p);
  }
  if (p.published && !bookLanguages(p).length) audit(s, actor, "book.save", p.id, { note: "published without a file: not on sale yet" });
  else audit(s, actor, "book.save", p.id, { published: p.published });
  return p;
}

export function setBookFile(s: DbState, lang: "en" | "fr", key: string | null, actor: string) {
  const p = theBook(s) as DigitalProduct | null;
  if (!p) throw new DomainError("Save the book details first.");
  if (lang === "en") p.filePathEn = key;
  else p.filePathFr = key;
  p.updatedAt = new Date().toISOString();
  audit(s, actor, key ? "book.file" : "book.file_removed", p.id, { lang });
}

export function setBookCover(s: DbState, coverPath: string, actor: string) {
  const p = theBook(s) as DigitalProduct | null;
  if (!p) throw new DomainError("Save the book details first.");
  p.coverPath = coverPath;
  audit(s, actor, "book.cover", p.id, {});
}

/** A pending purchase at the current price plus the tax rate from Settings (no hardcoded rate). */
export function startPurchase(s: DbState, input: { email: string; name: string; locale: "en" | "fr" }, now = new Date()): DigitalPurchase {
  const p = theBook(s);
  if (!p || !bookOnSale(p)) throw new DomainError("The recipe book is not available yet.");
  if (!bookLanguages(p).includes(input.locale)) throw new DomainError("This language is not available yet.");
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) throw new DomainError("Enter a valid email address.", "invalid", "email");
  const taxCents = applyBps(p.priceCents, s.settings.taxBps);
  const purchase: DigitalPurchase = {
    id: newId("dpu"), productId: p.id, locale: input.locale, email, name: input.name.trim().slice(0, 120),
    amountCents: p.priceCents + taxCents, taxCents, status: "pending", stripeSessionId: null, stripePaymentIntentId: null,
    paidAt: null, downloadTokenHash: null, downloadExpiresAt: null, downloadCount: 0, maxDownloads: MAX_DOWNLOADS, createdAt: now.toISOString(),
  };
  (s.digitalPurchases ??= []).push(purchase);
  return purchase;
}

/** Issues a fresh download link (the previous one stops working). Returns the token once. */
export function issueDownload(p: DigitalPurchase, now = new Date()) {
  const { token, hash } = newToken(32);
  p.downloadTokenHash = hash;
  p.downloadExpiresAt = new Date(now.getTime() + DOWNLOAD_DAYS * 86_400_000).toISOString();
  return token;
}

/**
 * The provider's signed webhook says paid. Idempotent per event; the amount must match exactly.
 * Returns the new download token the first time only (for the email), null on a repeat.
 */
export function applyDigitalPayment(s: DbState, e: { eventId: string; purchaseId: string; amountCents: number; currency: string; sessionId: string; paymentIntentId?: string | null }, now = new Date()) {
  const key = `digital:${e.eventId}`;
  if (s.webhookEvents.some((w) => w.key === key)) return null;
  s.webhookEvents.push({ key, receivedAt: now.toISOString() });
  const p = (s.digitalPurchases ?? []).find((x) => x.id === e.purchaseId);
  if (!p) throw new DomainError("Purchase not found");
  if (p.status === "paid") return null;
  if (e.amountCents !== p.amountCents || e.currency.toLowerCase() !== "cad") {
    audit(s, "webhook", "book.payment_mismatch", p.id, { expected: p.amountCents, got: e.amountCents });
    throw new DomainError("Payment amount does not match the purchase.");
  }
  Object.assign(p, { status: "paid", paidAt: now.toISOString(), stripeSessionId: e.sessionId, stripePaymentIntentId: e.paymentIntentId ?? null });
  audit(s, "webhook", "book.paid", p.id, { amountCents: p.amountCents });
  return issueDownload(p, now);
}

/** Right after payment: the buyer's own checkout session proves the purchase (same limits). */
export function redeemBySession(s: DbState, purchaseId: string, sessionId: string, now = new Date()) {
  const p = (s.digitalPurchases ?? []).find((x) => x.id === purchaseId);
  if (!p || !sessionId || p.stripeSessionId !== sessionId) return { ok: false as const, reason: "invalid" as const };
  return redeem(s, p, now);
}

/** A download: valid token, paid, not expired, under the limit. Returns the file key to serve. */
export function redeemDownload(s: DbState, token: string, now = new Date()) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { ok: false as const, reason: "invalid" as const };
  const hash = hashToken(token);
  return redeem(s, (s.digitalPurchases ?? []).find((x) => x.downloadTokenHash === hash), now);
}

function redeem(s: DbState, p: DigitalPurchase | undefined, now: Date) {
  if (!p || p.status !== "paid") return { ok: false as const, reason: "invalid" as const };
  if (!p.downloadExpiresAt || p.downloadExpiresAt < now.toISOString()) return { ok: false as const, reason: "expired" as const };
  if (p.downloadCount >= p.maxDownloads) return { ok: false as const, reason: "limit" as const };
  const book = (s.digitalProducts ?? []).find((x) => x.id === p.productId);
  const key = p.locale === "fr" ? book?.filePathFr : book?.filePathEn;
  if (!key) return { ok: false as const, reason: "missing" as const };
  p.downloadCount += 1;
  return { ok: true as const, key, locale: p.locale, title: (p.locale === "fr" && book?.fr?.title) || book?.title || "recipe-book" };
}
