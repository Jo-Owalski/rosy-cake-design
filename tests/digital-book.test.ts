import { describe, expect, it } from "vitest";
import { applyDigitalPayment, bookOnSale, redeemBySession, redeemDownload, saveBook, setBookFile, startPurchase, theBook } from "@/lib/services/digital";
import { freshStore, NOW } from "./helpers";

async function bookStore() {
  const store = freshStore();
  await store.tx((s) => saveBook(s, { title: "My recipes", titleFr: "Mes recettes", price: "15.00", published: "on" }, "owner", NOW));
  return store;
}

describe("digital recipe book", () => {
  it("is not on sale without a PDF, and only in languages that have one", async () => {
    const store = await bookStore();
    store.read((s) => { expect(bookOnSale(theBook(s))).toBe(false); });
    await expect(store.tx((s) => startPurchase(s, { email: "a@b.co", name: "", locale: "fr" }))).rejects.toThrow(/not available/);
    await store.tx((s) => setBookFile(s, "fr", "book_abcdef12", "owner"));
    store.read((s) => { expect(bookOnSale(theBook(s))).toBe(true); });
    await expect(store.tx((s) => startPurchase(s, { email: "a@b.co", name: "", locale: "en" }))).rejects.toThrow(/language/);
  });

  it("server price + Settings tax; paid only on a matching webhook, once; links expire and are counted", async () => {
    const store = await bookStore();
    await store.tx((s) => setBookFile(s, "fr", "book_abcdef12", "owner"));
    const taxBps = store.read((s) => s.settings.taxBps);
    const p = await store.tx((s) => startPurchase(s, { email: "Marie@Example.com ", name: "Marie", locale: "fr" }, NOW));
    expect(p.amountCents).toBe(1500 + Math.round((1500 * taxBps) / 10_000));
    expect(p.email).toBe("marie@example.com");
    await expect(store.tx((s) => applyDigitalPayment(s, { eventId: "evt_bad", purchaseId: p.id, amountCents: 1, currency: "cad", sessionId: "cs_1" }, NOW))).rejects.toThrow(/does not match/);
    const token = await store.tx((s) => applyDigitalPayment(s, { eventId: "evt_1", purchaseId: p.id, amountCents: p.amountCents, currency: "cad", sessionId: "cs_1" }, NOW));
    expect(token).toBeTruthy();
    expect(await store.tx((s) => applyDigitalPayment(s, { eventId: "evt_1", purchaseId: p.id, amountCents: p.amountCents, currency: "cad", sessionId: "cs_1" }, NOW))).toBeNull();
    store.read((s) => { expect(JSON.stringify(s.digitalPurchases)).not.toContain(token!); }); // only the hash is stored
    const ok = await store.tx((s) => redeemDownload(s, token!, NOW));
    expect(ok).toMatchObject({ ok: true, key: "book_abcdef12", locale: "fr" });
    expect((await store.tx((s) => redeemBySession(s, p.id, "cs_wrong", NOW))).ok).toBe(false);
    for (let i = 0; i < 4; i++) await store.tx((s) => redeemBySession(s, p.id, "cs_1", NOW));
    expect(await store.tx((s) => redeemDownload(s, token!, NOW))).toMatchObject({ ok: false, reason: "limit" });
    const later = new Date(NOW.getTime() + 31 * 86_400_000);
    store.read(() => undefined);
    await store.tx((s) => { s.digitalPurchases![0].downloadCount = 0; });
    expect(await store.tx((s) => redeemDownload(s, token!, later))).toMatchObject({ ok: false, reason: "expired" });
    expect(await store.tx((s) => redeemDownload(s, "not-a-real-token-xxxxxxxxxxxx", NOW))).toMatchObject({ ok: false, reason: "invalid" });
  });
});
