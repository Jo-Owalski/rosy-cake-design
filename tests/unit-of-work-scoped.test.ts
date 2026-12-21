import { describe, expect, it } from "vitest";
import { scopedStore, type Scope } from "@/lib/db/repos/unit-of-work";
import { rowsToState, stateToRows } from "@/lib/db/supabase/mapping";
import { createStandardOrder, transitionOrder } from "@/lib/services/orders";
import { recordManualPayment, refundPayment } from "@/lib/services/payments";
import { issueDocument } from "@/lib/services/invoices";
import { handleInbound } from "@/lib/services/conversations";
import { audience, queueCampaign, saveCampaign, sendCampaignBatch } from "@/lib/services/campaigns";
import { mockWhatsAppProvider } from "@/lib/providers/whatsapp";
import { readCredential, setCredential } from "@/lib/services/credentials";
import { addToCart, getCart } from "@/lib/services/cart";
import { fakeSupabase } from "./fake-supabase";
import { freshStore, openDate, baseOrder, NOW } from "./helpers";

/** The live path (load a scope → business rules → one atomic commit) over an in-memory fake client. */
function setup() {
  const seed = freshStore().read((s) => s);
  return { seed, fake: fakeSupabase(stateToRows(seed)) };
}
const orderScope = (date: string, extra: Partial<Scope> = {}): Scope => ({
  catalogue: true, dates: [date], contactEmails: ["test@example.com"], contactNumbers: ["+14032621234"], promoCodes: ["WELCOME10"], ...extra,
});

describe("scoped unit of work (live path, fake client)", () => {
  it("places an order with one commit: order, lines, capacity hold, customer, counter, promotion use", async () => {
    const { seed, fake } = setup();
    const date = openDate(6);
    const store = await scopedStore(fake.client, orderScope(date));
    const order = await createStandardOrder(store, { ...baseOrder(date), phone: "403 262 1234", promoCode: "WELCOME10" }, NOW);
    expect(fake.calls.commits).toBe(1);
    const db = rowsToState(fake.tables);
    const saved = db.orders.find((o) => o.id === order.orderId)!;
    expect(saved.items).toHaveLength(1);
    expect(saved.number).toBe(order.number);
    expect(db.orderSeq).toBe(seed.orderSeq + 1);
    expect(db.reservations.filter((r) => r.orderId === order.orderId && r.date === date)).toHaveLength(1);
    expect(db.contacts.some((c) => c.id === saved.contactId && c.email === "test@example.com")).toBe(true);
    expect(db.promotions.find((p) => p.code === "WELCOME10")!.usageCount).toBe(seed.promotions.find((p) => p.code === "WELCOME10")!.usageCount + 1);
    expect(db.redemptions.some((r) => r.orderId === order.orderId)).toBe(true);
    // Rows outside the scope were neither read into the operation nor touched.
    expect(db.orders.filter((o) => o.id !== order.orderId)).toEqual(rowsToState(stateToRows(seed)).orders);
  });

  it("refuses to overbook a date even when two checkouts read the same free slot", async () => {
    const { seed, fake } = setup();
    const date = openDate(8);
    const big = { ...baseOrder(date), quantity: seed.settings.dailyCapacity };
    const first = await scopedStore(fake.client, orderScope(date));
    const second = await scopedStore(fake.client, orderScope(date)); // reads before the first commits
    await createStandardOrder(first, big, NOW);
    await expect(createStandardOrder(second, big, NOW)).rejects.toThrow("fully booked");
    const db = rowsToState(fake.tables);
    expect(db.orders.filter((o) => o.requestedDate === date)).toHaveLength(1);
  });

  it("reloads and re-runs the rules when someone else changed the order in between", async () => {
    const { fake } = setup();
    const store = await scopedStore(fake.client, { orderIds: ["ord_demo_1"] });
    // Another request records a payment on the same order between our read and our commit.
    fake.onNextCommit(() => {
      const o = fake.tables.orders.find((x) => x.id === "ord_demo_1")!;
      o.updated_at = "2000-01-01T00:00:00.000Z";
    });
    await recordManualPayment(store, { orderId: "ord_demo_1", amountCents: 1000, method: "cash", reference: "cash", actor: "owner" }, NOW);
    expect(fake.calls.commits).toBe(2); // first refused (conflict), second applied after reload
    expect(rowsToState(fake.tables).payments.filter((p) => p.orderId === "ord_demo_1" && p.amountCents === 1000)).toHaveLength(1);
  });

  it("two payments on the same order from stale reads both land, with no history line lost", async () => {
    const { seed, fake } = setup();
    const a = await scopedStore(fake.client, { orderIds: ["ord_demo_1"] });
    const b = await scopedStore(fake.client, { orderIds: ["ord_demo_1"] });
    await recordManualPayment(a, { orderId: "ord_demo_1", amountCents: 700, method: "cash", reference: "a", actor: "owner" }, NOW);
    await recordManualPayment(b, { orderId: "ord_demo_1", amountCents: 800, method: "cash", reference: "b", actor: "owner" }, NOW);
    const db = rowsToState(fake.tables);
    expect(db.payments.filter((p) => p.orderId === "ord_demo_1" && [700, 800].includes(p.amountCents))).toHaveLength(2);
    const before = seed.orders.find((o) => o.id === "ord_demo_1")!.history.length;
    expect(db.orders.find((o) => o.id === "ord_demo_1")!.history.length).toBe(before + 2);
  });

  it("status change, refund and document numbering go through the same commit", async () => {
    const { seed, fake } = setup();
    const s1 = await scopedStore(fake.client, { orderIds: ["ord_demo_1"] });
    await transitionOrder(s1, { orderId: "ord_demo_1", to: "in_production", actor: "owner" }, NOW);
    const paid = await recordManualPayment(s1, { orderId: "ord_demo_1", amountCents: 2000, method: "cash", reference: "cash", actor: "owner" }, NOW);
    const s2 = await scopedStore(fake.client, { paymentIds: [paid.paymentId!] });
    await refundPayment(s2, { paymentId: paid.paymentId!, amountCents: 500, reason: "test", actor: "owner" }, NOW);
    const s3 = await scopedStore(fake.client, { orderIds: ["ord_demo_1"] });
    const inv = await issueDocument(s3, { orderId: "ord_demo_1", kind: "invoice", actor: "owner" }, NOW);
    const db = rowsToState(fake.tables);
    expect(db.orders.find((o) => o.id === "ord_demo_1")!.status).toBe("in_production");
    expect(db.refunds.filter((r) => r.paymentId === paid.paymentId)).toHaveLength(1);
    expect(db.invoices.find((i) => i.id === inv.id)!.number).toBe(inv.number);
    expect(db.invoiceSeq).toBe(seed.invoiceSeq + 1);
    expect(db.audit.length).toBeGreaterThan(seed.audit.length);
  });
});

describe("scoped unit of work: WhatsApp and campaigns (fake client)", () => {
  const inboundScope = (from: string, id: string): Scope => ({
    contactNumbers: [from], contactConversations: "with-messages", contactOrders: true, providerMessageIds: [id], webhookKeys: [`meta-msg:${id}`],
  });
  const msg = (id: string, from = "+15875550199") => ({ providerMessageId: id, fromE164: from, timestamp: NOW.toISOString(), type: "text" as const, text: "Bonjour, combien pour un gâteau ?", mediaId: null, isEcho: false });

  it("a first message from a new number creates the customer and the conversation; a redelivery is ignored", async () => {
    const { fake } = setup();
    const provider = mockWhatsAppProvider(async () => "wamid.out");
    const reply = async () => "";
    await handleInbound(await scopedStore(fake.client, inboundScope("+15875550199", "wamid.a")), msg("wamid.a"), { provider, reply }, NOW);
    const again = await handleInbound(await scopedStore(fake.client, inboundScope("+15875550199", "wamid.a")), msg("wamid.a"), { provider, reply }, NOW);
    expect(again.duplicate).toBe(true);
    const db = rowsToState(fake.tables);
    const contact = db.contacts.find((c) => c.whatsappE164 === "+15875550199")!;
    expect(contact.preferredLocale).toBe("fr");
    const conv = db.conversations.filter((c) => c.contactId === contact.id);
    expect(conv).toHaveLength(1);
    expect(db.messages.filter((m) => m.conversationId === conv[0].id)).toHaveLength(1);
  });

  it("two campaign batches started together never send the same person twice", async () => {
    const { fake } = setup();
    const admin = await scopedStore(fake.client, { allCampaigns: true, allContacts: true, whatsappTemplates: true });
    const id = await saveCampaign(admin, { name: "Spring", channel: "email", subject: "Spring", body: "New flavours. Reply STOP to unsubscribe.", templateName: null, segment: { tags: [] } }, "owner");
    const count = admin.read((s) => audience(s, s.campaigns.find((c) => c.id === id)!).length);
    await queueCampaign(await scopedStore(fake.client, { allCampaigns: true, allContacts: true }), id, count, "owner");
    const sent: string[] = [];
    const senders = { email: async (m: { to: string }) => (sent.push(m.to), { id: `e${sent.length}` }), whatsappMarketing: async () => ({ id: "w" }) };
    const b1 = await scopedStore(fake.client, { allCampaigns: true });
    const b2 = await scopedStore(fake.client, { allCampaigns: true }); // both read the same queued list
    await Promise.all([sendCampaignBatch(b1, senders), sendCampaignBatch(b2, senders)]);
    expect(sent.length).toBe(count);
    expect(new Set(sent).size).toBe(count);
  });
});

describe("scoped unit of work: settings, keys, carts (fake client)", () => {
  it("a stored key is encrypted in the table and reads back; settings and cart round-trip", async () => {
    const { fake } = setup();
    const master = Buffer.alloc(32, 7).toString("base64");
    await (await scopedStore(fake.client, { credentials: true })).tx((s) => setCredential(s, "stripe", "STRIPE_SECRET_KEY", "sk_test_abcdef123456", master, "owner"));
    expect(JSON.stringify(fake.tables.encrypted_credentials)).not.toContain("sk_test_abcdef123456");
    const keys = await scopedStore(fake.client, { credentials: true });
    expect(keys.read((s) => readCredential(s, "STRIPE_SECRET_KEY", master))).toBe("sk_test_abcdef123456");

    await (await scopedStore(fake.client, {})).tx((s) => void (s.settings.dailyCapacity = 9));
    expect((await scopedStore(fake.client, {})).read((s) => s.settings.dailyCapacity)).toBe(9);

    const id = await addToCart(await scopedStore(fake.client, { catalogue: true }), undefined, { productId: "prd_vanilla", variantId: "var_vanilla_6", quantity: 2 });
    await addToCart(await scopedStore(fake.client, { catalogue: true, cartIds: [id] }), id, { productId: "prd_vanilla", variantId: "var_vanilla_6", quantity: 1 });
    const cart = (await scopedStore(fake.client, { cartIds: [id] })).read((s) => getCart(s, id))!;
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0].quantity).toBe(3);
    expect(fake.tables.carts).toHaveLength(1);
  });
});
