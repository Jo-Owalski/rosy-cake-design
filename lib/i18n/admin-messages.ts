import type { Locale } from "./config";
import { translateError } from "./errors";

/**
 * Owner-dashboard flash messages (toasts) are written in English in the server actions.
 * runAdmin() translates them here for the owner's chosen dashboard language.
 */
const fr: Record<string, string> = {
  "A category with that name already exists.": "Une catégorie porte déjà ce nom.",
  "Add at least one size with a price.": "Ajoutez au moins un format avec un prix.",
  "Assistant resumed for new messages.": "L'assistant a repris pour les nouveaux messages.",
  "Assistant settings saved": "Réglages de l'assistant enregistrés",
  "Blocked dates must be YYYY-MM-DD": "Les dates bloquées doivent être au format AAAA-MM-JJ",
  "Brand colours saved": "Couleurs de la marque enregistrées",
  "Business details saved. Live on the storefront now.": "Coordonnées enregistrées. Elles sont maintenant en ligne sur la boutique.",
  "Campaign not found": "Campagne introuvable",
  "Campaign not found or already queued.": "Campagne introuvable ou déjà en file d'envoi.",
  "Category not found": "Catégorie introuvable",
  "Category saved": "Catégorie enregistrée",
  "Choose a category.": "Choisissez une catégorie.",
  "Choose a photo.": "Choisissez une photo.",
  "Choose at least one reminder channel.": "Choisissez au moins un canal de rappel.",
  "Codes use letters, numbers and dashes": "Les codes utilisent des lettres, des chiffres et des tirets",
  "Colours must be hex like #8E4A52": "Les couleurs doivent être au format hexadécimal, comme #8E4A52",
  "Confirm you have seen the funds before recording the payment.": "Confirmez avoir vu les fonds avant d'enregistrer le paiement.",
  "Demo data reset": "Données de démonstration réinitialisées",
  "Describe the photo (alt text) for accessibility.": "Décrivez la photo (texte alternatif) pour l'accessibilité.",
  "Document issued. It is now frozen and visible to the customer.": "Document émis. Il est maintenant figé et visible par le client.",
  "Draft saved": "Brouillon enregistré",
  "Enter a valid discount value.": "Entrez une valeur de rabais valide.",
  "Enter at least one value to save.": "Entrez au moins une valeur à enregistrer.",
  "Message sent.": "Message envoyé.",
  "Move this category's products before changing how it is sold.": "Déplacez les produits de cette catégorie avant de changer son mode de vente.",
  "Notification settings saved": "Réglages des notifications enregistrés",
  "Template name saved": "Nom du modèle enregistré",
  "Contact numbers saved": "Numéros du contact enregistrés",
  "Another contact already uses this WhatsApp number.": "Un autre contact utilise déjà ce numéro WhatsApp.",
  "Unknown template.": "Modèle inconnu.",
  "Order and payment rules saved. They apply to new orders and quotes; issued documents keep their original figures.": "Règles de commande et de paiement enregistrées. Elles s'appliquent aux nouvelles commandes et soumissions; les documents émis gardent leurs montants d'origine.",
  "Order entered": "Commande saisie",
  "Outside the 24-hour window: sent as your approved template.": "Hors de la fenêtre de 24 heures : envoyé avec votre modèle approuvé.",
  "Payment recorded": "Paiement enregistré",
  "Photo added": "Photo ajoutée",
  "Photo removed from the product": "Photo retirée du produit",
  "Prices must be positive.": "Les prix doivent être positifs.",
  "Product not found": "Produit introuvable",
  "Product saved": "Produit enregistré",
  "Promotion created": "Promotion créée",
  "Promotion not found": "Promotion introuvable",
  "Promotion updated": "Promotion mise à jour",
  "Quote saved. The customer sees it on their tracking page.": "Soumission enregistrée. Le client la voit sur sa page de suivi.",
  "Refund recorded in the ledger. Send the money back through Stripe or Interac yourself.": "Remboursement inscrit au registre. Renvoyez vous-même l'argent par Stripe ou Interac.",
  "Reminder days must be whole numbers like 7, 3, 1": "Les jours de rappel doivent être des nombres entiers, comme 7, 3, 1",
  "Reset is only available in mock mode.": "La réinitialisation n'est offerte qu'en mode simulé.",
  "Saved and encrypted. Values are masked from now on.": "Enregistré et chiffré. Les valeurs sont masquées désormais.",
  "Set ENCRYPTION_MASTER_KEY in the deployment environment before storing credentials here.": "Définissez ENCRYPTION_MASTER_KEY dans l'environnement de déploiement avant d'enregistrer des identifiants ici.",
  "Set the owner notification email in Settings first.": "Indiquez d'abord le courriel de notification dans les Réglages.",
  "Status updated": "Statut mis à jour",
  "Tags saved": "Étiquettes enregistrées",
  "Test sends are available for email campaigns. Test WhatsApp templates from Meta's template manager.": "Les envois test sont offerts pour les campagnes courriel. Testez les modèles WhatsApp dans le gestionnaire de modèles de Meta.",
  "Test sent to your notification email": "Test envoyé à votre courriel de notification",
  "That code already exists.": "Ce code existe déjà.",
  "Up to 12 sizes per product.": "Jusqu'à 12 formats par produit.",
  "Up to 8 photos per product.": "Jusqu'à 8 photos par produit.",
  "Write each line as: description | amount": "Écrivez chaque ligne ainsi : description | montant",
  "Write each size as: label | servings | price": "Écrivez chaque format ainsi : libellé | portions | prix",
  "You have taken over. The assistant will not reply.": "Vous avez pris le relais. L'assistant ne répondra pas.",
  "A final invoice needs the balance fully paid.": "Une facture finale exige que le solde soit entièrement payé.",
  "Choose the payment to acknowledge.": "Choisissez le paiement à confirmer.",
  "Contact not found": "Contact introuvable",
  "Conversation not found": "Conversation introuvable",
  "Create a quote first.": "Créez d'abord une soumission.",
  "Each quote line needs a description and a positive amount.": "Chaque ligne de soumission doit avoir une description et un montant positif.",
  "The French email must also say how to unsubscribe (se désabonner).": "Le courriel en français doit aussi indiquer comment se désabonner.",
  "Email campaigns must tell people how to unsubscribe.": "Les campagnes courriel doivent indiquer comment se désabonner.",
  "Only drafts can be edited.": "Seuls les brouillons peuvent être modifiés.",
  "Payment amount must be positive.": "Le montant du paiement doit être positif.",
  "Payment not found": "Paiement introuvable",
  "Price the order before issuing an invoice.": "Établissez le prix de la commande avant d'émettre une facture.",
  "Quotes can only be sent before the order is accepted.": "Les soumissions ne peuvent être envoyées qu'avant l'acceptation de la commande.",
  "Refund exceeds the amount paid.": "Le remboursement dépasse le montant payé.",
  "This contact has no WhatsApp number.": "Ce contact n'a pas de numéro WhatsApp.",
  "WhatsApp campaigns need an approved marketing template name.": "Les campagnes WhatsApp exigent le nom d'un modèle marketing approuvé.",
  "Write a message.": "Écrivez un message.",
  "Unexpected currency": "Devise inattendue",
};

const patterns: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Queued for (\d+) recipient\(s\)\. Sending runs in small batches from the scheduled job\.$/, (m) => `En file d'envoi pour ${m[1]} destinataire(s). L'envoi se fait par petits lots par la tâche planifiée.`],
  [/^(\d+) new contact\(s\) imported\. No marketing consent was assumed\.$/, (m) => `${m[1]} nouveau(x) contact(s) importé(s). Aucun consentement marketing n'a été présumé.`],
  [/^Audience changed to (\d+)\. Review and confirm again\.$/, (m) => `L'audience est maintenant de ${m[1]}. Vérifiez et confirmez de nouveau.`],
  [/^Cannot move from (\w+) to (\w+)\.$/, (m) => `Impossible de passer de ${m[1]} à ${m[2]}.`],
  [/^Connection OK: (.*)$/, (m) => `Connexion réussie : ${m[1]}`],
];

export function translateAdmin(message: string, locale: Locale): string {
  if (locale === "en") return message;
  if (fr[message]) return fr[message];
  for (const [re, f] of patterns) {
    const m = re.exec(message);
    if (m) return f(m);
  }
  return translateError(message, locale);
}
