import { createMockRepos } from "@/lib/db/repos/mock";
import { describe, expect, it } from "vitest";
import { addToCart, cartView, clearCart, getCart, updateCartLine } from "@/lib/services/cart";
import { createStandardOrder } from "@/lib/services/orders";
import { audience, queueCampaign, saveCampaign, sendCampaignBatch } from "@/lib/services/campaigns";
import { recordConsent, commitContactImport } from "@/lib/services/contacts";
import { setCredential, readCredential } from "@/lib/services/credentials";
import { baseOrder, freshStore, NOW, openDate } from "./helpers";

describe("cart and multi-item checkout (Commerce pattern)", () => {
  it("cart merges identical lines, validates input and never stores prices", async () => {
    const store = freshStore();
    const id = await addToCart(store, undefined, { productId: "prd_vanilla", variantId: "var_vanilla_6", quantity: 1 });
    await addToCart(store, id, { productId: "prd_vanilla", variantId: "var_vanilla_6", quantity: 2 });
    await expect(addToCart(store, id, { productId: "prd_vanilla", variantId: "bogus", quantity: 1 })).rejects.toThrow(/not available/);
    await expect(addToCart(store, id, { productId: "prd_vanilla", variantId: "var_vanilla_6", quantity: 99 })).rejects.toThrow(/quantity/);
    const cart = store.read((s) => getCart(s, id))!;
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0].quantity).toBe(3);
    expect(JSON.stringify(cart)).not.toMatch(/price/i);
    await updateCartLine(store, id, cart.lines[0].id, 0);
    expect(store.read((s) => cartView(s, getCart(s, id)).count)).toBe(0);
    await clearCart(store, id);
    expect(store.read((s) => getCart(s, id))).toBeNull();
  });
  it("multi-line order re-prices every line on the server and applies the strictest notice", async () => {
    const store = freshStore();
    const res = await createStandardOrder(store, {
      ...baseOrder(openDate(5)),
      lines: [
        { productId: "prd_vanilla", variantId: "var_vanilla_6", quantity: 1 },
        { productId: "prd_choc", variantId: "var_choc_8", quantity: 2 },
      ],
    }, NOW);
    const order = store.read((s) => s.orders.find((o) => o.id === res.orderId)!);
    expect(order.items).toHaveLength(2);
    expect(order.totals!.subtotalCents).toBe(8500 + 2 * 13500);
    expect(order.totals!.totalCents).toBe(order.totals!.subtotalCents + order.totals!.taxCents);
  });
  it("a quote-only product can never be checked out from the cart", async () => {
    const store = freshStore();
    const quoteOnly = store.read((s) => s.products.find((p) => p.pricing === "quote")!);
    await expect(addToCart(store, undefined, { productId: quoteOnly.id, variantId: "x", quantity: 1 })).rejects.toThrow();
  });
});

describe("campaigns respect consent", () => {
  it("audience = tags AND explicit marketing consent; withdrawal before sending skips the person", async () => {
    const store = freshStore();
    await store.tx((s) => recordConsent(s, "con_noah", "email", true, "test", "checkbox"));
    const id = await saveCampaign(store, { name: "Spring", channel: "email", subject: "Hi", body: "Hello. Reply STOP to unsubscribe.", templateName: null, segment: { tags: [] } }, "owner");
    const count = store.read((s) => audience(s, s.campaigns.find((c) => c.id === id)!).length);
    expect(count).toBe(2); // Ava (seed consent) + Noah; Léa has no email or consent
    await expect(queueCampaign(store, id, count + 1, "owner")).rejects.toThrow(/changed/);
    await queueCampaign(store, id, count, "owner");
    await store.tx((s) => recordConsent(s, "con_noah", "email", false, "unsubscribe link", "click"));
    const sent: string[] = [];
    const result = await sendCampaignBatch(store, { email: async (m) => (sent.push(m.to), { id: "e1" }), whatsappMarketing: async () => ({ id: "w1" }) });
    expect(result).toMatchObject({ sent: 1, skipped: 1 });
    expect(sent).toEqual(["ava.demo@example.com"]);
    expect((await sendCampaignBatch(store, { email: async () => ({ id: "x" }), whatsappMarketing: async () => ({ id: "y" }) })).sent).toBe(0); // no resend
  });
  it("WhatsApp campaigns require an approved template; email needs an unsubscribe line", async () => {
    const store = freshStore();
    await expect(saveCampaign(store, { name: "W", channel: "whatsapp", subject: "", body: "hello there", templateName: null, segment: { tags: [] } }, "o")).rejects.toThrow(/template/);
    await expect(saveCampaign(store, { name: "E", channel: "email", subject: "s", body: "hello there", templateName: null, segment: { tags: [] } }, "o")).rejects.toThrow(/unsubscribe/);
  });
  it("contact import inserts only new rows and never grants marketing consent", async () => {
    const store = freshStore();
    const before = store.read((s) => s.consentEvents.length);
    const n = await commitContactImport(createMockRepos(store).contacts, "name,phone,email\nAva,403-555-0101,\nNew Person,(403) 262-1234,\n", ["fair"], "owner");
    expect(n).toBe(1);
    expect(store.read((s) => s.contacts.find((c) => c.name === "New Person")!.tags)).toEqual(["fair"]);
    expect(store.read((s) => s.consentEvents.length)).toBe(before);
  });
});

describe("credentials", () => {
  it("are stored encrypted, masked, audited without the value, and bound to their name", () => {
    const store = freshStore();
    const master = Buffer.alloc(32, 7).toString("base64");
    const s = structuredClone(store.read((x) => x)) as Parameters<typeof setCredential>[0];
    setCredential(s, "stripe", "STRIPE_SECRET_KEY", "sk_test_abcdef123456", master, "owner");
    const entry = s.credentials[0];
    expect(entry.ciphertext).not.toContain("sk_test");
    expect(entry.last4).toBe("••••3456");
    expect(JSON.stringify(s.audit.at(-1))).not.toContain("sk_test");
    expect(readCredential(s, "STRIPE_SECRET_KEY", master)).toBe("sk_test_abcdef123456");
    expect(readCredential(s, "STRIPE_SECRET_KEY", Buffer.alloc(32, 8).toString("base64"))).toBeUndefined();
    expect(() => setCredential(s, "stripe", "NOT_A_FIELD", "value123", master, "owner")).toThrow();
  });
});
