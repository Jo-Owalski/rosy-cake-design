import { describe, expect, it } from "vitest";
import { createQuote, createRequest } from "@/lib/services/orders";
import { DomainError } from "@/lib/services/common";
import { freshStore, NOW, openDate } from "./helpers";

const request = (over: Record<string, unknown> = {}) => ({ kind: "custom" as const, requestedDate: openDate(40), name: "Phone Customer", phone: "403 262 1234", description: "Two-tier cake for a birthday party", fulfillment: "delivery" as const, deliveryAddress: "123 Main St SW, Calgary", media: [], source: "manual" as const, ...over });

describe("manual orders: pickup or delivery, same rules and fee as checkout", () => {
  it("delivery needs an address and points the owner to that field", async () => {
    const store = freshStore();
    const err = await createRequest(store, request({ deliveryAddress: "" }), NOW).catch((e) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect(err.message).toMatch(/needs an address/);
    expect(err.field).toBe("deliveryAddress");
  });

  it("delivery is refused when it is turned off in Settings", async () => {
    const store = freshStore();
    await store.tx((s) => void (s.settings.deliveryEnabled = false));
    await expect(createRequest(store, request(), NOW)).rejects.toThrow(/not offered/);
    await expect(createRequest(store, request({ fulfillment: "pickup", deliveryAddress: undefined }), NOW)).resolves.toBeTruthy();
  });

  it("a delivery order keeps its address; the quote totals only what the owner priced (no hidden fee)", async () => {
    const store = freshStore();
    const { orderId } = await createRequest(store, request(), NOW);
    const q = await createQuote(store, { orderId, lines: [{ description: "Cake", amountCents: 20000 }, { description: "Delivery", amountCents: 2500 }], actor: "owner" }, NOW);
    expect(q.totals.subtotalCents).toBe(22500);
    expect(q.totals.deliveryCents).toBe(0);
    const order = store.read((s) => s.orders.find((o) => o.id === orderId)!);
    expect(order.fulfillment).toBe("delivery");
    expect(order.deliveryAddress).toBe("123 Main St SW, Calgary");
  });
});
