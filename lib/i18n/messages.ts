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

export function reminderEmail(locale: Locale, p: { kind: "deposit" | "balance"; name: string; orderNumber: string; amountCents: number; dueDate: string; payUrl?: string; interac?: boolean }) {
  const amount = formatMoney(p.amountCents, locale);
  const date = formatDay(p.dueDate, locale);
  if (locale === "fr") {
    return {
      subject: `Rappel : ${KIND.fr[p.kind]} pour la commande ${p.orderNumber}`,
      body: `Bonjour ${p.name},\n\nUn ${KIND.fr[p.kind]} d'au plus ${amount} est dû le ${date} pour la commande ${p.orderNumber}.${p.payUrl ? `\n\nPayer maintenant : ${p.payUrl}` : ""}\n\n${p.interac ? "Si vous avez déjà payé par virement Interac, merci! Nous le confirmerons dès que nous le verrons dans notre compte." : "Si c'est déjà fait, merci! Nous le confirmerons sous peu."}\n\nRosy Cake Design`,
    };
  }
  return {
    subject: `Reminder: ${KIND.en[p.kind]} for order ${p.orderNumber}`,
    body: `Hi ${p.name},\n\nA ${KIND.en[p.kind]} of up to ${amount} is due on ${date} for order ${p.orderNumber}.${p.payUrl ? `\n\nPay now: ${p.payUrl}` : ""}\n\n${p.interac ? "If you already paid by Interac e-Transfer, thank you! We confirm it as soon as we see it in our account." : "If you have already paid, thank you! We will confirm it shortly."}\n\nRosy Cake Design`,
  };
}

/** Parameters for the approved utility template {{1}} name, {{2}} order, {{3}} amount, {{4}} due date. */
export function reminderTemplateParams(locale: Locale, p: { name: string; orderNumber: string; amountCents: number; dueDate: string }) {
  return [p.name, p.orderNumber, formatMoney(p.amountCents, locale), formatDay(p.dueDate, locale)];
}

export type { SystemTemplateKey as WhatsappTemplateKey } from "@/lib/db/types";
import type { SystemTemplateKey } from "@/lib/db/types";

/**
 * The three WhatsApp templates the app sends: Meta category, the {{n}} parameters in the order
 * the code passes them, and a suggested body for the owner to submit in each language.
 * Parameter lists mirror reminderTemplateParams (reminders), sendTemplate in conversations
 * (one parameter: the owner's text) and campaigns (one parameter: first name).
 */
export const whatsappTemplateSpecs: Record<SystemTemplateKey, { category: "utility" | "marketing"; params: ("name" | "order" | "amount" | "due" | "text")[]; button?: Record<Locale, string>; body: Record<Locale, string> }> = {
  paymentReminder: {
    category: "utility",
    params: ["name", "order", "amount", "due"],
    // URL button whose last part is the signed pay link token: {APP_URL}/{lang}/pay/{{1}}.
    button: { en: "Pay now", fr: "Payer maintenant" },
    body: {
      en: "Hi {{1}}, a payment for order {{2}} is due: {{3}} by {{4}}. If you already paid by Interac e-Transfer, thank you, we will confirm it shortly. Rosy Cake Design",
      fr: "Bonjour {{1}}, un paiement pour la commande {{2}} est dû : {{3}} au plus tard le {{4}}. Si vous avez déjà payé par virement Interac, merci, nous le confirmerons sous peu. Rosy Cake Design",
    },
  },
  orderUpdate: {
    category: "utility",
    params: ["text"],
    body: {
      en: "Update about your Rosy Cake Design order: {{1}}",
      fr: "Nouvelles de votre commande Rosy Cake Design : {{1}}",
    },
  },
  marketing: {
    category: "marketing",
    params: ["name"],
    body: {
      en: "Hi {{1}}, something sweet is coming from Rosy Cake Design! Reply STOP to stop receiving offers.",
      fr: "Bonjour {{1}}, une douceur arrive chez Rosy Cake Design! Répondez ARRÊT pour ne plus recevoir d'offres.",
    },
  },
};

/** Sample values for the admin preview, formatted like the real sends. */
/** Starting point for the owner's own marketing templates: a reusable promo-code message. */
export const promoCodeTemplateSuggestion = {
  name: "rosy_promo_code",
  label: { en: "Promo code", fr: "Code promo" },
  body: {
    en: "Hi {{1}}, enjoy {{2}} off your next Rosy Cake Design order with the code {{3}}, valid until {{4}}. Order on our website. Reply STOP to stop receiving our offers.",
    fr: "Bonjour {{1}}, profitez de {{2}} de rabais sur votre prochaine commande Rosy Cake Design avec le code {{3}}, valable jusqu'au {{4}}. Commandez sur notre site. Répondez ARRÊT pour ne plus recevoir nos offres.",
  },
  examples: { en: ["Marie", "15%", "SPRING15", "May 31"], fr: ["Marie", "15 %", "PRINTEMPS15", "31 mai"] },
} as const;

export function whatsappTemplateSample(key: SystemTemplateKey, locale: Locale, dueDate: string): string[] {
  if (key === "paymentReminder") return reminderTemplateParams(locale, { name: "Marie", orderNumber: "RCD-1042", amountCents: 4500, dueDate });
  if (key === "orderUpdate") return [locale === "fr" ? "Votre gâteau sera prêt à récupérer samedi à 11 h." : "Your cake is ready for pickup on Saturday at 11 am."];
  return ["Marie"];
}

/** Replaces {{1}}, {{2}}… with the given values. */
export function fillTemplate(body: string, values: string[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (m, n) => values[Number(n) - 1] ?? m);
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
