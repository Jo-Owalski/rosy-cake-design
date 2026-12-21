import { describe, expect, it } from "vitest";
import { translateHistoryEvent } from "@/lib/i18n/history";
import adminFr from "@/lib/i18n/dictionaries/admin-fr";
import adminEn from "@/lib/i18n/dictionaries/admin-en";

const fr = { status: adminFr.status, methods: adminFr.order.methods };
const en = { status: adminEn.status, methods: adminEn.order.methods };

describe("order history shown in the dashboard language (stored lines unchanged)", () => {
  it("translates the lines the app writes", () => {
    expect(translateHistoryEvent("Refund 5.00 CAD recorded", "fr", fr)).toMatch(/^Remboursement de 5,00\s\$ inscrit$/);
    expect(translateHistoryEvent("Payment 35.70 CAD via stripe", "fr", fr)).toMatch(/^Paiement de 35,70\s\$ par carte \(Stripe\)$/);
    expect(translateHistoryEvent("Deposit received — order confirmed", "fr", fr)).toBe("Acompte reçu — commande confirmée");
    expect(translateHistoryEvent("Status confirmed → in_production", "fr", fr)).toBe(`Statut : ${adminFr.status.confirmed} → ${adminFr.status.in_production}`);
    expect(translateHistoryEvent("Status confirmed → in_production", "en", en)).toBe(`Status: ${adminEn.status.confirmed} → ${adminEn.status.in_production}`);
    expect(translateHistoryEvent("Quote v2 sent", "fr", fr)).toBe("Devis v2 envoyé");
  });
  it("leaves English and unknown lines as stored", () => {
    expect(translateHistoryEvent("Refund 5.00 CAD recorded", "en", en)).toBe("Refund 5.00 CAD recorded");
    expect(translateHistoryEvent("Something custom", "fr", fr)).toBe("Something custom");
  });
});
