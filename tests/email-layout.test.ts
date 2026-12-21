import { describe, expect, it } from "vitest";
import { renderEmail } from "@/lib/email/layout";
import { campaignEmail, emailSamples, paymentReminderEmail } from "@/lib/email/messages";

const footer = { brandName: "Rosy Cake Design", address: "Calgary, AB", contactPhone: "+1 403 555 0100", contactEmail: "hello@rosycake.com" };

describe("branded emails", () => {
  it("every sample renders in English and French with HTML and a plain-text version", () => {
    for (const l of ["en", "fr"] as const) {
      for (const s of emailSamples(l, footer, "https://www.rosycake.com")) {
        expect(s.email.subject.length).toBeGreaterThan(3);
        expect(s.email.html).toMatch(/^<!doctype html>/);
        expect(s.email.html).toContain(`lang="${l}-CA"`);
        expect(s.email.body).toContain("Rosy Cake Design");
        expect(s.email.html).toContain("#BB2258");
      }
    }
  });

  it("user content is escaped: names, campaign text and links cannot inject HTML", () => {
    const evil = `<script>alert(1)</script><img src=x onerror=alert(2)>`;
    const r = paymentReminderEmail("fr", { kind: "deposit", name: evil, orderNumber: "RCD-1", amountCents: 100, dueDate: "2027-01-01", payUrl: "javascript:alert(3)" }, footer);
    expect(r.html).not.toMatch(/<script|<img src=x|javascript:/i);
    expect(r.html).toContain("&lt;script&gt;");
    const c = campaignEmail("en", { subject: evil, body: `Hi\n\n${evil}` }, { ...footer, address: evil });
    expect(c.html).not.toMatch(/<script|<img src=x/i);
    expect(c.html).toContain("&lt;img src=x");
  });

  it("footer shows only the business facts that are set; marketing emails carry the opt-out line", () => {
    const { html, text } = renderEmail({ locale: "en", title: "T", paragraphs: ["p"] }, { brandName: "Rosy Cake Design", address: "", contactPhone: "", contactEmail: "" });
    expect(text).not.toMatch(/undefined|null/);
    expect(html).not.toContain("STOP");
    expect(campaignEmail("fr", { subject: "S", body: "B" }, footer).body).toMatch(/STOP/);
  });

  it("the payment reminder has the Pay now button and the order summary", () => {
    const r = paymentReminderEmail("en", { kind: "balance", name: "Ava", orderNumber: "RCD-9", amountCents: 12000, dueDate: "2027-02-01", payUrl: "https://www.rosycake.com/en/pay/tok" }, footer);
    expect(r.html).toContain('href="https://www.rosycake.com/en/pay/tok"');
    expect(r.body).toContain("Pay now: https://www.rosycake.com/en/pay/tok");
    expect(r.body).toMatch(/Amount due: \$120\.00/);
  });
});
