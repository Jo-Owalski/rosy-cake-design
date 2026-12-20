import { describe, expect, it } from "vitest";
import { listCampaigns, listOrders, listProducts, listPromotions, paginate, pickSort } from "@/lib/services/admin-lists";
import { freshStore } from "./helpers";

const state = () => freshStore().read((s) => structuredClone(s));

describe("admin list helpers", () => {
  it("paginates by 20 and clamps the page", () => {
    const r = paginate(Array.from({ length: 45 }, (_, i) => i), "9");
    expect([r.total, r.pages, r.page, r.rows.length]).toEqual([45, 3, 3, 5]);
    expect(paginate([], "0")).toMatchObject({ total: 0, pages: 1, page: 1 });
  });
  it("accepts known sort keys only", () => {
    expect(pickSort("-name", ["name"] as const, "name")).toEqual({ sort: "-name", key: "name", dir: -1 });
    expect(pickSort("1;drop", ["name"] as const, "name").sort).toBe("name");
  });
});

describe("listOrders", () => {
  it("filters by search, status, payment, fulfilment, language, dates and contact", () => {
    const s = state();
    const all = listOrders(s);
    expect(all.total).toBe(s.orders.length);
    const first = s.orders[0];
    expect(listOrders(s, { q: first.number.toLowerCase() }).rows.map((r) => r.order.id)).toEqual([first.id]);
    expect(listOrders(s, { status: first.status }).rows.every((r) => r.order.status === first.status)).toBe(true);
    expect(listOrders(s, { payment: "refunded" }).total).toBe(s.orders.filter((o) => o.paymentStatus === "refunded").length);
    expect(listOrders(s, { fulfillment: "delivery" }).rows.every((r) => r.order.fulfillment === "delivery")).toBe(true);
    expect(listOrders(s, { from: "2999-01-01" }).total).toBe(0);
    expect(listOrders(s, { to: "2000-01-01" }).total).toBe(0);
    expect(listOrders(s, { contact: first.contactId }).rows.every((r) => r.order.contactId === first.contactId)).toBe(true);
    const phone = s.contacts.find((c) => c.id === first.contactId)!.phoneE164!;
    expect(listOrders(s, { q: phone.slice(-7) }).rows.map((r) => r.order.id)).toContain(first.id);
  });
  it("sorts by date (default) and number", () => {
    const s = state();
    const dates = listOrders(s).rows.map((r) => r.order.requestedDate);
    expect(dates).toEqual([...dates].sort());
    const nums = listOrders(s, { sort: "-number" }).rows.map((r) => r.order.number);
    expect(nums).toEqual([...nums].sort().reverse());
  });
});

describe("listProducts, listCampaigns, listPromotions", () => {
  it("filter and sort the catalogue", () => {
    const s = state();
    const cat = s.products[0].category;
    expect(listProducts(s, { category: cat }).rows.every((p) => p.category === cat)).toBe(true);
    expect(listProducts(s, { published: "no" }).rows.every((p) => !p.published)).toBe(true);
    expect(listProducts(s, { pricing: "quote" }).rows.every((p) => p.pricing === "quote")).toBe(true);
    const names = listProducts(s).rows.map((p) => p.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "fr")));
    expect(listProducts(s, { q: "zzzz" }).total).toBe(0);
  });
  it("filter campaigns by channel and status, promotions by state and type", () => {
    const s = state();
    expect(listCampaigns(s, { channel: "whatsapp" }).rows.every((c) => c.channel === "whatsapp")).toBe(true);
    expect(listCampaigns(s, { status: "draft" }).total).toBe(s.campaigns.filter((c) => c.status === "draft").length);
    expect(listPromotions(s, { state: "active" }).rows.every((p) => p.active)).toBe(true);
    expect(listPromotions(s, { kind: "fixed" }).rows.every((p) => p.kind === "fixed")).toBe(true);
    const code = s.promotions.find((p) => p.code)?.code;
    if (code) expect(listPromotions(s, { q: code.toLowerCase() }).total).toBeGreaterThan(0);
  });
});
