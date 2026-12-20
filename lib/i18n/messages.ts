import type { Locale } from "./config";
import { formatDay, formatMoney } from "./format";

/**
 * Customer-facing transactional messages (email, WhatsApp) in the customer's language.
 * The language comes from the order (order.locale) or the contact (contact.preferredLocale).
 */

/** Meta template language code for each locale. The owner approves each template in both languages. */
export const whatsappTemplateLanguage: Record<Locale, string> = { en: "en", fr: "fr" };

export function customerLocale(order?: { locale?: Locale } | null, contact?: { preferredLocale?: Locale } | null): Locale {
  return order?.locale ?? contact?.preferredLocale ?? "en";
}

const KIND = { en: { deposit: "deposit", balance: "balance" }, fr: { deposit: "acompte", balance: "solde" } } as const;

export function reminderEmail(locale: Locale, p: { kind: "deposit" | "balance"; name: string; orderNumber: string; amountCents: number; dueDate: string; trackingUrl?: string }) {
  const amount = formatMoney(p.amountCents, locale);
  const date = formatDay(p.dueDate, locale);
  if (locale === "fr") {
    return {
      subject: `Rappel : ${KIND.fr[p.kind]} pour la commande ${p.orderNumber}`,
      body: `Bonjour ${p.name},\n\nUn ${KIND.fr[p.kind]} d'au plus ${amount} est dû le ${date} pour la commande ${p.orderNumber}.${p.trackingUrl ? `\n\nDétails et paiement : ${p.trackingUrl}` : ""}\n\nSi vous avez déjà payé par virement Interac, merci! Nous le confirmerons dès que nous le verrons dans notre compte.\n\nRosy Cake Design`,
    };
  }
  return {
    subject: `Reminder: ${KIND.en[p.kind]} for order ${p.orderNumber}`,
    body: `Hi ${p.name},\n\nA ${KIND.en[p.kind]} of up to ${amount} is due on ${date} for order ${p.orderNumber}.${p.trackingUrl ? `\n\nDetails and payment: ${p.trackingUrl}` : ""}\n\nIf you already paid by Interac e-Transfer, thank you! We confirm it as soon as we see it in our account.\n\nRosy Cake Design`,
  };
}

/** Parameters for the approved utility template {{1}} name, {{2}} order, {{3}} amount, {{4}} due date. */
export function reminderTemplateParams(locale: Locale, p: { name: string; orderNumber: string; amountCents: number; dueDate: string }) {
  return [p.name, p.orderNumber, formatMoney(p.amountCents, locale), formatDay(p.dueDate, locale)];
}

/** Language rule appended to the assistant instructions. Facts and prices are never translated by guessing numbers. */
export function assistantLanguageRule(locale: Locale): string {
  return locale === "fr"
    ? "Language: the customer's preferred language is French (Canada). Reply in French unless the customer writes to you in English, then reply in English. Translate business facts faithfully; never change any number, price, date or policy when translating."
    : "Language: the customer's preferred language is English. Reply in English unless the customer writes to you in French, then reply in French (Canada). Translate business facts faithfully; never change any number, price, date or policy when translating.";
}

/** Very small heuristic to notice a customer switching language on WhatsApp (no library). */
export function detectLocale(text: string): Locale | null {
  const t = ` ${text.toLowerCase()} `;
  const fr = [" bonjour", " merci", " gâteau", " gateau", " combien", " je ", " vous ", " commande", " est-ce", " svp", " s'il", " oui ", " salut"];
  const en = [" hello", " hi ", " thanks", " thank you", " cake", " how much", " i ", " you ", " order", " please", " yes "];
  const f = fr.filter((w) => t.includes(w)).length;
  const e = en.filter((w) => t.includes(w)).length;
  if (f >= 2 && f > e) return "fr";
  if (e >= 2 && e > f) return "en";
  return null;
}
