import type { Locale } from "./config";

/**
 * Customer-facing domain messages are written in English at the source (lib/domain, lib/services).
 * This maps them to French for display. Unknown messages are returned unchanged (English), never dropped.
 */
const exact: Record<string, string> = {
  "Choose the book's language.": "Choisissez la langue du livre.",
  "The recipe book is not available yet.": "Le livre de recettes n'est pas encore disponible.",
  "This language is not available yet.": "Cette langue n'est pas encore disponible.",
  "Enter a valid email address.": "Entrez une adresse courriel valide.",
  "Choose a valid date.": "Choisissez une date valide.",
  "That date is too far ahead to book online.": "Cette date est trop éloignée pour être réservée en ligne.",
  "We are closed on that day.": "Nous sommes fermés ce jour-là.",
  "That date is unavailable.": "Cette date n'est pas disponible.",
  "That date is fully booked. Please choose another date.": "Cette date est complète. Veuillez en choisir une autre.",
  "Someone else changed this at the same time. Please try again.": "Quelqu'un d'autre a modifié ces données au même moment. Veuillez réessayer.",
  "This promotion is not active.": "Cette promotion n'est pas active.",
  "This promotion has not started yet.": "Cette promotion n'a pas encore commencé.",
  "This promotion has expired.": "Cette promotion est expirée.",
  "This promotion is no longer available.": "Cette promotion n'est plus offerte.",
  "No eligible items for this promotion.": "Aucun article admissible à cette promotion.",
  "Minimum spend not reached.": "Montant minimum d'achat non atteint.",
  "That promo code is not valid.": "Ce code promo n'est pas valide.",
  "Empty file.": "Fichier vide.",
  "Each photo must be 8 MB or less.": "Chaque photo doit faire 8 Mo ou moins.",
  "Photos must be JPEG, PNG, WebP or HEIC.": "Les photos doivent être en JPEG, PNG, WebP ou HEIC.",
  "Choose a valid flavour.": "Choisissez une saveur valide.",
  "Choose a valid size.": "Choisissez un format valide.",
  "Enter a valid phone number.": "Entrez un numéro de téléphone valide.",
  "Enter a phone number.": "Entrez un numéro de téléphone.",
  "Enter a valid WhatsApp number.": "Entrez un numéro WhatsApp valide.",
  "Enter your WhatsApp number, or tick “My WhatsApp number is the same as my phone”.": "Entrez votre numéro WhatsApp, ou cochez « Mon numéro WhatsApp est le même que mon téléphone ».",
  "Enter a valid Canadian phone number (10 digits).": "Entrez un numéro canadien à 10 chiffres.",
  "Enter a valid Canadian WhatsApp number (10 digits).": "Entrez un numéro WhatsApp canadien à 10 chiffres.",
  "Enter a Canadian phone number (10 digits).": "Entrez un numéro canadien à 10 chiffres.",
  "Invalid WhatsApp number": "Numéro WhatsApp invalide",
  "Needs a name and a valid phone or email": "Il faut un nom et un téléphone ou un courriel valide",
  "Give us a phone number or an email so we can reach you.": "Indiquez un numéro de téléphone ou un courriel pour que nous puissions vous joindre.",
  "Invalid inscription.": "Inscription non valide.",
  "Invalid quantity.": "Quantité non valide.",
  "Keep the inscription under 60 characters.": "L'inscription doit compter moins de 60 caractères.",
  "Delivery needs an address (or choose pickup).": "La livraison nécessite une adresse (ou choisissez le retrait).",
  "Our online shop opens soon. Orders and requests are not open yet. Thank you for your patience!": "Notre boutique en ligne ouvre bientôt. Les commandes et les demandes ne sont pas encore ouvertes. Merci de votre patience!",
  "Delivery is not offered at the moment. Choose pickup.": "La livraison n'est pas offerte pour le moment. Choisissez le retrait.",
  "Tell us a little more about what you have in mind.": "Dites-nous-en un peu plus sur votre idée.",
  "This item does not take an inscription.": "Cet article ne permet pas d'inscription.",
  "This item is not available to order online.": "Cet article ne peut pas être commandé en ligne.",
  "This item is not available.": "Cet article n'est pas disponible.",
  "This order has no confirmed price yet.": "Cette commande n'a pas encore de prix confirmé.",
  "This quote can no longer be accepted.": "Ce devis ne peut plus être accepté.",
  "This quote has been replaced. Please review the latest version.": "Ce devis a été remplacé. Veuillez consulter la dernière version.",
  "This quote has expired. Contact us for an updated quote.": "Ce devis a expiré. Contactez-nous pour un devis à jour.",
  "This quote was already accepted.": "Ce devis a déjà été accepté.",
  "Too many items in one order.": "Trop d'articles dans une même commande.",
  "Please choose a size.": "Veuillez choisir un format.",
  "Could not add to cart.": "Impossible d'ajouter au panier.",
  "Your cart is full.": "Votre panier est plein.",
  "Your cart is empty.": "Votre panier est vide.",
  "Order not found": "Commande introuvable",
  "Incorrect password.": "Mot de passe incorrect.",
  "Too many attempts. Please wait a minute.": "Trop de tentatives. Veuillez patienter une minute.",
  "Too many requests. Please wait a minute.": "Trop de demandes. Veuillez patienter une minute.",
  "Something went wrong. Please try again.": "Une erreur s'est produite. Veuillez réessayer.",
  "Something went wrong.": "Une erreur s'est produite.",
  "Check the highlighted fields.": "Vérifiez les champs indiqués.",
  "Choose a date": "Choisissez une date",
  "Enter your name": "Entrez votre nom",
  "Enter a valid email": "Entrez un courriel valide",
};

const patterns: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Please allow at least (\d+) days' notice\.$/, (m) => `Veuillez prévoir un délai d'au moins ${m[1]} jours.`],
];

export function translateError(message: string, locale: Locale): string {
  if (locale === "en") return message;
  if (exact[message]) return exact[message];
  for (const [re, f] of patterns) {
    const m = re.exec(message);
    if (m) return f(m);
  }
  return message;
}

export const frenchErrorKeys = Object.keys(exact);
