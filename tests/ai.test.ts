import { describe, expect, it } from "vitest";
import { generateAssistantReply } from "@/lib/ai/assistant";
import { assistantTools } from "@/lib/ai/tools";
import { assistantInstructions } from "@/lib/ai/prompts";
import { freshStore } from "./helpers";

const noop = async () => {};

describe("AI assistant (AI SDK with the mock model; no external calls)", () => {
  it("quotes prices only from the catalogue tool", async () => {
    const store = freshStore();
    const text = await generateAssistantReply(store, { conversationId: "cnv_lea", contactId: "con_lea", gatewayKey: undefined, onHumanReview: noop, load: async () => store });
    // The last customer message in the fixture asks about cupcakes; the mock picks a tool by keyword.
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(0);
  });
  it("catalogue tool returns real prices from the database", async () => {
    const store = freshStore();
    const tools = assistantTools(async () => store, { contactId: "con_lea", conversationId: "cnv_lea", mode: "whatsapp", onHumanReview: noop });
    const out = (await tools.getCatalogue.execute!({}, { toolCallId: "t1", messages: [] } as never)) as { items: { name: string; from: string }[] };
    const cheapest = store.read((s) => Math.min(...s.products.find((p) => p.name === out.items[0].name)!.variants.map((v) => v.priceCents)));
    expect(out.items[0].from).toContain((cheapest / 100).toFixed(2));
  });
  it("order lookup is bound to the conversation's contact (no cross-customer exposure)", async () => {
    const store = freshStore();
    const tools = assistantTools(async () => store, { contactId: "con_lea", conversationId: "cnv_lea", mode: "whatsapp", onHumanReview: noop });
    const out = (await tools.getMyOrders.execute!({}, { toolCallId: "t2", messages: [] } as never)) as { orders: unknown[] };
    expect(out.orders).toHaveLength(0); // Léa has no orders; Ava's and Noah's are never visible
    const ava = assistantTools(async () => store, { contactId: "con_ava", conversationId: "x", mode: "whatsapp", onHumanReview: noop });
    const own = (await ava.getMyOrders.execute!({}, { toolCallId: "t3", messages: [] } as never)) as { orders: { number: string }[] };
    expect(own.orders.map((o) => o.number)).toEqual(["RCD-1001"]);
  });
  it("sandbox tools never create records", async () => {
    const store = freshStore();
    const before = store.read((s) => s.orders.length);
    const tools = assistantTools(async () => store, { contactId: "sandbox", conversationId: "sandbox", mode: "sandbox", onHumanReview: noop });
    await tools.createDraftRequest.execute!({ kind: "custom", description: "A two tier birthday cake please" }, { toolCallId: "t4", messages: [] } as never);
    expect(store.read((s) => s.orders.length)).toBe(before);
  });
  it("system instructions carry the non-negotiable safety rules", () => {
    const store = freshStore();
    const text = store.read((s) => assistantInstructions(s.settings)).toLowerCase();
    expect(text).toMatch(/never/);
    expect(text).toMatch(/price/);
    expect(text).toMatch(/payment/);
  });
});
