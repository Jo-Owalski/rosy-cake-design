import { describe, expect, it } from "vitest";
import { signPayToken, verifyPayToken } from "@/lib/domain/pay-link";
import { runDueReminders } from "@/lib/services/reminders";
import { reminderEmail } from "@/lib/i18n/messages";
import { acceptQuote, createQuote } from "@/lib/services/orders";
import { freshStore, NOW } from "./helpers";

const SECRET = "test-secret-0123456789abcdef0123456789";

describe("Pay now link", () => {
  it("signs the order id with an expiry; tampering or expiry is refused", () => {
    const token = signPayToken(SECRET, "ord_demo_1", NOW);
    expect(verifyPayToken(SECRET, token, NOW)).toEqual({ orderId: "ord_demo_1" });
    expect(verifyPayToken(SECRET, token.replace("ord_demo_1", "ord_demo_2"), NOW)).toEqual({ error: "invalid" });
    expect(verifyPayToken("other-secret-0123456789abcdef01234", token, NOW)).toEqual({ error: "invalid" });
    expect(verifyPayToken(SECRET, token, new Date(NOW.getTime() + 31 * 86_400_000))).toEqual({ error: "expired" });
    expect(token).not.toMatch(/\d+\.\d{2}\b.*\$/); // never an amount
  });

  it("reminder emails carry the pay link; Interac is mentioned only when an Interac email is set", () => {
    const base = { kind: "deposit" as const, name: "Ava", orderNumber: "RCD-1001", amountCents: 3570, dueDate: "2027-03-10" };
    const withLink = reminderEmail("fr", { ...base, payUrl: "https://rosycake.com/fr/pay/x", interac: false });
    expect(withLink.body).toContain("Payer maintenant : https://rosycake.com/fr/pay/x");
    expect(withLink.body).not.toMatch(/Interac/);
    expect(reminderEmail("en", { ...base, interac: true }).body).toMatch(/Interac/);
  });

  it("the reminder job sends the link by email and the token as the WhatsApp button suffix", async () => {
    const store = freshStore();
    await store.tx((s) => void (s.settings.reminderChannels = ["email", "whatsapp"]));
    // Quoted custom order, quote accepted: the deposit and balance reminders are scheduled.
    await store.tx((s) => void (s.settings.taxBps = 0));
    const q = await createQuote(store, { orderId: "ord_demo_2", lines: [{ description: "Wedding cake", amountCents: 30000 }], depositBps: 4000, actor: "owner" }, NOW);
    await acceptQuote(store, { orderId: "ord_demo_2", quoteId: q.id }, NOW);
    const jobs = store.read((s) => s.reminderJobs.filter((j) => j.orderId === "ord_demo_2"));
    expect(jobs.length).toBeGreaterThan(0);
    const at = new Date(`${jobs[0].sendOn}T18:00:00Z`);
    const emails: string[] = [];
    const suffixes: (string | undefined)[] = [];
    await runDueReminders(store, {
      email: async (m) => (emails.push(m.body), { id: "e" }),
      whatsappTemplate: async (_to, _t, _p, _l, suffix) => (suffixes.push(suffix), { id: "w" }),
      payLink: (orderId, locale) => ({ token: `tok-${orderId}`, url: `https://rosycake.com/${locale}/pay/tok-${orderId}` }),
    }, at);
    expect(emails.length + suffixes.length).toBeGreaterThan(0);
    for (const b of emails) expect(b).toMatch(/\/pay\/tok-ord_/);
    for (const s of suffixes) expect(s).toMatch(/^tok-ord_/);
  });
});
