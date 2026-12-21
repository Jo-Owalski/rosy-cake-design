import { describe, expect, it } from "vitest";
import { diffStates } from "@/lib/db/repos/unit-of-work";
import { createStandardOrder, transitionOrder } from "@/lib/services/orders";
import { recordManualPayment } from "@/lib/services/payments";
import { issueDocument } from "@/lib/services/invoices";
import { freshStore, openDate, baseOrder, NOW } from "./helpers";

/** The diff decides what the commit_changes SQL function writes; it is tested on real operations. */
describe("unit of work: diff between before and after an operation", () => {
  it("placing an order writes the order, its lines, history, reservation, contact and counter, and checks capacity on that date", async () => {
    const store = freshStore();
    const before = store.read((s) => s);
    const date = openDate(6);
    await createStandardOrder(store, { ...baseOrder(date), phone: "403 262 1234", promoCode: "WELCOME10" }, NOW).catch(async () => createStandardOrder(store, { ...baseOrder(date), phone: "403 262 1234" }, NOW));
    const after = store.read((s) => s);
    const c = diffStates(before, after, NOW);
    expect(c.upserts.orders?.length).toBe(1);
    expect(c.upserts.order_items?.length).toBe(1);
    expect(c.upserts.order_history?.length).toBe(1);
    expect(c.upserts.reservations?.map((r) => r.local_date)).toEqual([date]);
    expect(c.capacity).toEqual({ dates: [date], daily: after.settings.dailyCapacity });
    expect(c.upserts.app_counters?.find((r) => r.key === "orderSeq")?.value).toBe(before.orderSeq + 1);
    expect(c.expect_orders).toEqual([]); // a new order has nothing to compare against
    expect(c.deletes).toEqual({});
  });

  it("changing an existing order asks the database to confirm nobody else changed it", async () => {
    const store = freshStore();
    const before = store.read((s) => s);
    await transitionOrder(store, { orderId: "ord_demo_1", to: "in_production", actor: "owner" }, NOW);
    const c = diffStates(before, store.read((s) => s), NOW);
    expect(c.expect_orders).toEqual([{ id: "ord_demo_1", updated_at: before.orders.find((o) => o.id === "ord_demo_1")!.updatedAt }]);
    expect(c.upserts.order_history?.length).toBe(1); // only the new history line, not the whole history
    expect(c.upserts.audit_events?.length).toBe(1);
  });

  it("promotion usage is sent as an increment, documents only as inserts", async () => {
    const store = freshStore();
    const before = store.read((s) => s);
    await store.tx((s) => void (s.promotions[0].usageCount += 1));
    const c = diffStates(before, store.read((s) => s), NOW);
    expect(c.promo_deltas).toEqual([{ id: before.promotions[0].id, delta: 1 }]);
    expect(c.upserts.promotions).toBeUndefined();

    const b2 = store.read((s) => s);
    await recordManualPayment(store, { orderId: "ord_demo_1", amountCents: 1000, method: "cash", reference: "cash", actor: "owner" }, NOW);
    await issueDocument(store, { orderId: "ord_demo_1", kind: "invoice", actor: "owner" }, NOW);
    const c2 = diffStates(b2, store.read((s) => s), NOW);
    expect(c2.upserts.invoices?.length).toBe(1);
    expect(c2.upserts.payments?.length).toBe(1);
    const tampered = store.read((s) => s);
    tampered.invoices[0].number = "X";
    expect(() => diffStates(store.read((s) => s), tampered, NOW)).toThrow("immutable");
  });
});

describe("unit of work: consent history", () => {
  it("two consent changes in the same millisecond are both kept", async () => {
    const store = freshStore();
    const before = store.read((s) => s);
    const at = NOW.toISOString();
    await store.tx((s) => {
      s.consentEvents.push({ contactId: "con_ava", channel: "email", status: "revoked", source: "a", evidence: "a", at });
      s.consentEvents.push({ contactId: "con_ava", channel: "email", status: "granted", source: "b", evidence: "b", at });
    });
    const c = diffStates(before, store.read((s) => s), NOW);
    expect(c.upserts.consent_events?.map((r) => r.status)).toEqual(["revoked", "granted"]);
  });
});
