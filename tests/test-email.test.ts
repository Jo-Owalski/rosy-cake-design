import { describe, expect, it } from "vitest";
import { translateAdmin } from "@/lib/i18n/admin-messages";

describe("owner test email messages (EN/FR)", () => {
  it("confirmation and errors are translated for the French dashboard", () => {
    expect(translateAdmin("Test email sent to a@b.ca. Check your inbox (and spam folder).", "fr")).toBe("Courriel de test envoyé à a@b.ca. Vérifiez votre boîte de réception (et les indésirables).");
    expect(translateAdmin("Resend is not configured (RESEND_API_KEY and EMAIL_FROM).", "fr")).toMatch(/^Resend n'est pas configuré/);
    expect(translateAdmin("Too many test emails. Please wait a few minutes.", "fr")).toMatch(/^Trop de courriels de test/);
  });
});
