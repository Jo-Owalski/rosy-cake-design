import { describe, expect, it } from "vitest";
import { applyBps, depositSplit, dollarsToCents, formatCAD } from "@/lib/domain/money";
import { computeTotals } from "@/lib/domain/pricing";
import { evaluatePromotion, type Promotion } from "@/lib/domain/promotions";
import { canTransition } from "@/lib/domain/orders";
import { normalizePhone } from "@/lib/domain/phone";
import { checkRequestedDate, localDate } from "@/lib/domain/dates";
import { canSend, isStopMessage } from "@/lib/domain/consent";
import { planReminders, reminderStillNeeded } from "@/lib/domain/reminders";
import { checkUpload } from "@/lib/domain/uploads";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/security/crypto";
import { aiSettingsSchema } from "@/lib/providers/ai";
import { verifyMetaSignature, normalizeMetaWebhook } from "@/lib/providers/whatsapp";
import { createHmac } from "node:crypto";

describe("money", () => {
  it("CAD300 with a 40% deposit yields 120 / 180", () => {
    expect(depositSplit(30000, 4000)).toEqual({ deposit: 12000, balance: 18000 });
  });
  it("rounds half up in integer cents", () => {
    expect(applyBps(8500, 500)).toBe(425);
    expect(applyBps(1, 5000)).toBe(1);
  });
  it("parses dollars safely", () => {
    expect(dollarsToCents("85")).toBe(8500);
    expect(dollarsToCents("$1,200.5")).toBe(120050);
    expect(() => dollarsToCents("12.345")).toThrow();
  });
  it("formats CAD", () => expect(formatCAD(8500)).toContain("85.00"));
  it("computes totals with GST after discount", () => {
    const t = computeTotals({ lines: [{ productId: "p", variantId: null, name: "x", unitPriceCents: 10000, quantity: 1, lineTotalCents: 10000 }], discountCents: 1000, deliveryCents: 2500, taxBps: 500, depositBps: 4000 });
    expect(t).toMatchObject({ subtotalCents: 10000, taxCents: 575, totalCents: 12075, depositCents: 4830, balanceCents: 7245 });
  });
});

describe("promotions", () => {
  const promo: Promotion = { id: "p", name: "x", code: "X", kind: "percent", value: 1000, startsAt: null, endsAt: "2027-01-01T00:00:00Z", minSpendCents: 5000, eligibleProductIds: [], usageLimit: 1, usageCount: 0, active: true, showOnStorefront: false };
  const lines = [{ productId: "a", lineTotalCents: 8500 }];
  it("applies percent discount", () => expect(evaluatePromotion(promo, lines, new Date("2026-12-01"))).toEqual({ ok: true, discountCents: 850 }));
  it("rejects expired", () => expect(evaluatePromotion(promo, lines, new Date("2027-02-01")).ok).toBe(false));
  it("rejects when cap reached", () => expect(evaluatePromotion({ ...promo, usageCount: 1 }, lines, new Date("2026-12-01")).ok).toBe(false));
  it("enforces minimum spend", () => expect(evaluatePromotion(promo, [{ productId: "a", lineTotalCents: 100 }], new Date("2026-12-01")).ok).toBe(false));
});

describe("orders & dates", () => {
  it("only permitted transitions", () => {
    expect(canTransition("awaiting_deposit", "confirmed")).toBe(true);
    expect(canTransition("requested", "fulfilled")).toBe(false);
  });
  it("uses the Calgary calendar date", () => {
    expect(localDate(new Date("2027-03-02T05:00:00Z"))).toBe("2027-03-01");
  });
  it("rejects dates inside the lead time, closed days and invalid input", () => {
    const now = new Date("2027-03-02T17:00:00Z");
    const opts = { leadTimeDays: 3, closedWeekdays: [0, 1], blockedDates: ["2027-03-10"], maxDaysAhead: 180, now };
    expect(checkRequestedDate("2027-03-03", opts).ok).toBe(false);
    expect(checkRequestedDate("2027-03-07", opts).ok).toBe(false); // Sunday
    expect(checkRequestedDate("2027-03-10", opts).ok).toBe(false);
    expect(checkRequestedDate("2027-02-30", opts).ok).toBe(false);
    expect(checkRequestedDate("2027-03-06", opts).ok).toBe(true);
  });
  it("normalizes Canadian phones to E.164", () => {
    expect(normalizePhone("(403) 262-1234")).toBe("+14032621234");
    expect(normalizePhone("12")).toBeNull();
  });
});

describe("consent & reminders", () => {
  it("marketing requires explicit grant; suppression always wins", () => {
    const ev = [{ contactId: "c", channel: "email" as const, status: "granted" as const, source: "s", evidence: "e", at: "2026-01-01" }];
    expect(canSend([], [], "email", "marketing")).toBe(false);
    expect(canSend(ev, [], "email", "marketing")).toBe(true);
    expect(canSend(ev, ["email"], "email", "marketing")).toBe(false);
    expect(canSend([], [], "email", "transactional")).toBe(true);
    expect(isStopMessage(" STOP ")).toBe(true);
  });
  it("plans 7/3/1 reminders with unique keys and skips past dates", () => {
    const items = planReminders({ orderId: "o", kind: "balance", dueDate: "2027-03-20", offsetsDays: [7, 3, 1], channels: ["email"], today: "2027-03-15" });
    expect(items.map((i) => i.sendOn)).toEqual(["2027-03-17", "2027-03-19"]);
    expect(new Set(items.map((i) => i.key)).size).toBe(2);
  });
  it("paid or rescheduled orders suppress reminders", () => {
    expect(reminderStillNeeded({ status: "confirmed", outstandingCents: 0, dueDate: "d" }, { dueDate: "d" })).toBe(false);
    expect(reminderStillNeeded({ status: "confirmed", outstandingCents: 10, dueDate: "e" }, { dueDate: "d" })).toBe(false);
    expect(reminderStillNeeded({ status: "confirmed", outstandingCents: 10, dueDate: "d" }, { dueDate: "d" })).toBe(true);
  });
});

describe("security helpers", () => {
  it("rejects files whose bytes do not match the declared type", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(checkUpload({ size: 100, type: "image/png" }, png).ok).toBe(true);
    expect(checkUpload({ size: 100, type: "image/jpeg" }, png).ok).toBe(false);
    expect(checkUpload({ size: 100, type: "image/png" }, new TextEncoder().encode("<script>alert(1)</script>")).ok).toBe(false);
    expect(checkUpload({ size: 20 * 1024 * 1024, type: "image/png" }, png).ok).toBe(false);
  });
  it("encrypts credentials with key versions and detects tampering", () => {
    const blob = encryptSecret("sk_test_123456", "master-1", 1);
    expect(decryptSecret(blob, { 1: "master-1" })).toBe("sk_test_123456");
    expect(() => decryptSecret(blob, { 1: "other" })).toThrow();
    const tampered = blob.slice(0, -2) + (blob.endsWith("A") ? "B" : "A") + blob.slice(-1);
    expect(() => decryptSecret(tampered, { 1: "master-1" })).toThrow();
    expect(maskSecret("sk_test_123456")).toBe("••••3456");
  });
  it("only accepts models from the registry", () => {
    const base = { instructions: "", businessFacts: "", enabled: false, maxStepsPerReply: 3, maxRepliesPerConversationPerDay: 20 };
    expect(aiSettingsSchema.safeParse({ ...base, model: "anthropic/claude-sonnet-5-5" }).success).toBe(true);
    expect(aiSettingsSchema.safeParse({ ...base, model: "mock/assistant" }).success).toBe(true);
    expect(aiSettingsSchema.safeParse({ ...base, model: "made-up/model" }).success).toBe(false);
    expect(aiSettingsSchema.safeParse({ ...base, model: "mock/assistant", maxStepsPerReply: 50 }).success).toBe(false);
  });
  it("verifies Meta signatures on the raw body and parses echoes", () => {
    const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.1", from: "14035550101", timestamp: "1700000000", type: "image", image: { id: "m1", caption: "like this" } }], message_echoes: [{ id: "wamid.2", from: "14035550000", to: "14035550101", timestamp: "1700000001", type: "text", text: { body: "hi" } }] } }] }] });
    const sig = "sha256=" + createHmac("sha256", "app-secret").update(body).digest("hex");
    expect(verifyMetaSignature(body, sig, "app-secret")).toBe(true);
    expect(verifyMetaSignature(body + " ", sig, "app-secret")).toBe(false);
    const msgs = normalizeMetaWebhook(JSON.parse(body));
    expect(msgs).toHaveLength(2);
    expect(msgs[0]).toMatchObject({ type: "image", mediaId: "m1", isEcho: false, fromE164: "+14035550101" });
    expect(msgs[1]).toMatchObject({ isEcho: true, fromE164: "+14035550101" }); // echo: the customer is the recipient
  });
});
