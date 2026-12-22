import type { Locale } from "@/lib/i18n/config";
import { formatDay, formatMoney } from "@/lib/i18n/format";
import { renderEmail, type EmailFooter } from "./layout";

/**
 * Every email the app sends, in English and French, in the branded layout. Each returns the
 * subject, the plain-text body (kept for every inbox) and the HTML version.
 */
export type BuiltEmail = { subject: string; body: string; html: string };

const KIND = { en: { deposit: "deposit", balance: "balance" }, fr: { deposit: "acompte", balance: "solde" } } as const;

export function paymentReminderEmail(locale: Locale, p: { kind: "deposit" | "balance"; name: string; orderNumber: string; amountCents: number; dueDate: string; payUrl?: string; interac?: boolean }, footer: EmailFooter): BuiltEmail {
  const amount = formatMoney(p.amountCents, locale);
  const date = formatDay(p.dueDate, locale);
  const fr = locale === "fr";
  const kind = KIND[locale][p.kind];
  const subject = fr ? `Rappel : ${kind} pour la commande ${p.orderNumber}` : `Reminder: ${kind} for order ${p.orderNumber}`;
  const { html, text } = renderEmail(
    {
      locale,
      preheader: fr ? `${amount} à payer au plus tard le ${date}` : `${amount} due by ${date}`,
      title: fr ? `Petit rappel pour votre commande ${p.orderNumber}` : `A friendly reminder for order ${p.orderNumber}`,
      paragraphs: [
        fr ? `Bonjour ${p.name},` : `Hi ${p.name},`,
        fr ? `Un ${kind} est attendu pour votre commande. Vous pouvez le régler en ligne en toute sécurité.` : `A ${kind} is due for your order. You can pay it online securely.`,
        p.interac
          ? fr ? "Si vous avez déjà payé par virement Interac, merci! Nous le confirmerons dès que nous le verrons dans notre compte." : "If you already paid by Interac e-Transfer, thank you! We confirm it as soon as we see it in our account."
          : fr ? "Si c'est déjà fait, merci! Nous le confirmerons sous peu." : "If you have already paid, thank you! We will confirm it shortly.",
      ],
      info: [
        { label: fr ? "Commande" : "Order", value: p.orderNumber },
        { label: fr ? "Montant dû" : "Amount due", value: amount },
        { label: fr ? "Au plus tard le" : "Due by", value: date },
      ],
      ...(p.payUrl ? { button: { label: fr ? "Payer maintenant" : "Pay now", url: p.payUrl } } : {}),
    },
    footer,
  );
  return { subject, body: text, html };
}

/** Owner-written campaign text, in the layout, with the opt-out line (marketing). */
export function campaignEmail(locale: Locale, p: { subject: string; body: string }, footer: EmailFooter): BuiltEmail {
  const fr = locale === "fr";
  const { html, text } = renderEmail(
    {
      locale,
      title: p.subject,
      paragraphs: p.body.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean),
      unsubscribe: fr
        ? "Vous recevez ce courriel parce que vous avez accepté de recevoir nos offres. Pour ne plus en recevoir, répondez simplement STOP à ce courriel."
        : "You receive this email because you agreed to receive our offers. To stop receiving them, simply reply STOP to this email.",
    },
    footer,
  );
  return { subject: p.subject, body: text, html };
}

/** To the owner: a card payment was disputed. */
export function disputeAlertEmail(locale: Locale, p: { orderNumber: string; amountCents: number }, footer: EmailFooter): BuiltEmail {
  const fr = locale === "fr";
  const amount = formatMoney(p.amountCents, locale);
  const { html, text } = renderEmail(
    {
      locale,
      title: fr ? `Contestation de paiement : ${p.orderNumber}` : `Card dispute: ${p.orderNumber}`,
      paragraphs: [
        fr ? `Un client conteste un paiement par carte de ${amount} pour la commande ${p.orderNumber}.` : `A customer disputed a card payment of ${amount} for order ${p.orderNumber}.`,
        fr ? "Répondez dans le tableau de bord Stripe avant la date limite indiquée par Stripe. La commande est signalée dans votre tableau de bord." : "Answer it in the Stripe dashboard before the deadline Stripe shows. The order is flagged in your dashboard.",
      ],
      button: { label: fr ? "Ouvrir Stripe" : "Open Stripe", url: "https://dashboard.stripe.com/disputes" },
    },
    footer,
  );
  return { subject: fr ? `Contestation de paiement : ${p.orderNumber}` : `Card dispute: ${p.orderNumber}`, body: text, html };
}

/** To the signed-in admin only: checks that Resend works. */
export function testEmail(locale: Locale, footer: EmailFooter): BuiltEmail {
  const fr = locale === "fr";
  const { html, text } = renderEmail(
    {
      locale,
      title: fr ? "Courriel de test" : "Test email",
      paragraphs: [
        fr ? "Ce courriel a été envoyé depuis Admin → Réglages → Intégrations. Resend fonctionne, et vos courriels ont cette apparence." : "This email was sent from Admin → Settings → Integrations. Resend works, and this is how your emails look.",
      ],
    },
    footer,
  );
  return { subject: fr ? "Courriel de test — Rosy Cake Design" : "Test email — Rosy Cake Design", body: text, html };
}

/** After a paid recipe-book purchase: the download link (expires, limited downloads). */
export function bookDownloadEmail(locale: Locale, b: { name: string; title: string; url: string; days: number; max: number; amountCents: number }, footer: EmailFooter): BuiltEmail {
  const fr = locale === "fr";
  const { html, text } = renderEmail(
    {
      locale,
      preheader: fr ? "Votre livre de recettes est prêt à télécharger." : "Your recipe book is ready to download.",
      title: fr ? "Merci pour votre achat!" : "Thank you for your purchase!",
      paragraphs: [
        b.name ? (fr ? `Bonjour ${b.name},` : `Hi ${b.name},`) : fr ? "Bonjour," : "Hello,",
        fr ? `Votre livre « ${b.title} » est prêt. Le lien est personnel : il fonctionne pendant ${b.days} jours, pour ${b.max} téléchargements.` : `Your book “${b.title}” is ready. The link is personal: it works for ${b.days} days, for ${b.max} downloads.`,
      ],
      info: [{ label: fr ? "Total payé" : "Total paid", value: formatMoney(b.amountCents, locale) }],
      button: { label: fr ? "Télécharger le livre (PDF)" : "Download the book (PDF)", url: b.url },
    },
    footer,
  );
  return { subject: fr ? `Votre livre de recettes — ${b.title}` : `Your recipe book — ${b.title}`, body: text, html };
}

/** Samples for the admin preview page (fictional values). */
export function emailSamples(locale: Locale, footer: EmailFooter, siteUrl: string): { key: string; label: string; email: BuiltEmail }[] {
  const fr = locale === "fr";
  return [
    { key: "reminder", label: fr ? "Rappel de paiement (client)" : "Payment reminder (customer)", email: paymentReminderEmail(locale, { kind: "deposit", name: "Marie", orderNumber: "RCD-1042", amountCents: 4500, dueDate: "2027-01-15", payUrl: `${siteUrl}/${locale}/pay/example`, interac: false }, footer) },
    { key: "campaign", label: fr ? "Campagne (client, marketing)" : "Campaign (customer, marketing)", email: campaignEmail(locale, { subject: fr ? "Nouveautés de saison" : "New this season", body: fr ? "Bonjour Marie,\n\nDe nouvelles saveurs arrivent ce mois-ci.\n\nÀ bientôt!" : "Hi Marie,\n\nNew flavours arrive this month.\n\nSee you soon!" }, footer) },
    { key: "dispute", label: fr ? "Contestation de paiement (vous)" : "Card dispute (you)", email: disputeAlertEmail(locale, { orderNumber: "RCD-1042", amountCents: 4500 }, footer) },
    { key: "test", label: fr ? "Courriel de test (vous)" : "Test email (you)", email: testEmail(locale, footer) },
    { key: "book", label: fr ? "Livre de recettes (client)" : "Recipe book (customer)", email: bookDownloadEmail(locale, { name: "Marie", title: fr ? "Mes recettes" : "My recipes", url: `${siteUrl}/api/book/download/example`, days: 30, max: 5, amountCents: 1574 }, footer) },
  ];
}
