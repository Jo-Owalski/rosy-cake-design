import type { Locale } from "./config";
import { formatMoney } from "./format";

/**
 * Order history lines are stored in English (an audit trail that never changes). The dashboard
 * shows them in the owner's language: known sentences are translated at display time; anything
 * unknown is shown as stored.
 */
type Labels = { status: Record<string, string>; methods: Record<string, string> };

const cents = (amount: string) => Math.round(Number(amount) * 100);

export function translateHistoryEvent(event: string, locale: Locale, labels: Labels): string {
  const money = (amount: string) => formatMoney(cents(amount), locale);
  const status = (s: string) => labels.status[s] ?? s;
  const method = (m: string) => labels.methods[m] ?? m;
  let m: RegExpExecArray | null;
  if ((m = /^Status (\w+) → (\w+)( \(override\))?$/.exec(event)))
    return locale === "fr" ? `Statut : ${status(m[1])} → ${status(m[2])}${m[3] ? " (forcé)" : ""}` : `Status: ${status(m[1])} → ${status(m[2])}${m[3] ? " (override)" : ""}`;
  if (locale === "en") return event;
  const fixed: Record<string, string> = {
    "Order placed online": "Commande passée en ligne",
    "Deposit received — order confirmed": "Acompte reçu — commande confirmée",
    "Paid after hold expired and the date is full — owner must reconcile": "Payé après l'expiration de la réservation, et la date est complète — à régulariser",
    "Payment received for a cancelled order — needs reconciliation": "Paiement reçu pour une commande annulée — à régulariser",
  };
  if (fixed[event]) return fixed[event];
  if ((m = /^Payment ([\d.]+) CAD via (\w+)$/.exec(event))) return `Paiement de ${money(m[1])} par ${method(m[2])}`;
  if ((m = /^Refund ([\d.]+) CAD recorded$/.exec(event))) return `Remboursement de ${money(m[1])} inscrit`;
  if ((m = /^Refund ([\d.]+) CAD made in Stripe$/.exec(event))) return `Remboursement de ${money(m[1])} fait dans Stripe`;
  if ((m = /^Quote v(\d+) sent$/.exec(event))) return `Devis v${m[1]} envoyé`;
  if ((m = /^Quote v(\d+) accepted$/.exec(event))) return `Devis v${m[1]} accepté`;
  if ((m = /^Request submitted with (\d+) photo\(s\)$/.exec(event))) return `Demande envoyée avec ${m[1]} photo(s)`;
  if ((m = /^Card dispute opened \(([\d.]+) CAD, ([\w_]+)\): answer it in Stripe$/.exec(event))) return `Contestation de paiement ouverte (${money(m[1])}, ${m[2]}) : répondez dans Stripe`;
  if ((m = /^Card dispute closed: ([\w_]+)$/.exec(event))) return `Contestation de paiement close : ${m[1] === "won" ? "gagnée" : m[1] === "lost" ? "perdue" : m[1]}`;
  return event;
}
