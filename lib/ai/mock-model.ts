import { MockLanguageModelV4 } from "ai/test";
import type { LanguageModelV4CallOptions, LanguageModelV4Content } from "@ai-sdk/provider";

/**
 * Deterministic mock model for demo/test mode (pattern from vercel/ai-chatbot
 * lib/ai/models.mock.ts). It never calls an API. It exercises the same tool-calling
 * loop as a real model: pick a tool from keywords, then phrase the tool result.
 */
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 20, text: 20, reasoning: 0 },
};

type Part = { type: string; text?: string; toolName?: string; output?: { type: string; value?: unknown } };

function lastUserText(prompt: LanguageModelV4CallOptions["prompt"]): string {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const m = prompt[i];
    if (m.role === "user") return (m.content as Part[]).filter((p) => p.type === "text").map((p) => p.text).join(" ");
  }
  return "";
}

function lastToolResult(prompt: LanguageModelV4CallOptions["prompt"]): { toolName: string; value: unknown } | null {
  const m = prompt.at(-1);
  if (m?.role !== "tool") return null;
  const part = (m.content as Part[]).find((p) => p.type === "tool-result");
  return part ? { toolName: part.toolName ?? "", value: part.output?.value } : null;
}

export function decide(prompt: LanguageModelV4CallOptions["prompt"]): LanguageModelV4Content[] {
  const result = lastToolResult(prompt);
  if (result) {
    const v = result.value as Record<string, unknown>;
    let text = "Thanks! Let me check that for you.";
    if (result.toolName === "getCatalogue") {
      const items = (v.items as { name: string; from: string; notice: string }[]) ?? [];
      text = `Here is what you can order online: ${items.map((i) => `${i.name} from ${i.from} (${i.notice} notice)`).join("; ")}. Custom and wedding cakes are quoted by our designer.`;
    } else if (result.toolName === "requestHumanReview") {
      text = "I've passed this to our cake designer, who will reply here personally.";
    } else if (result.toolName === "getMyOrders") {
      const orders = (v.orders as { number: string; status: string; date: string }[]) ?? [];
      text = orders.length ? orders.map((o) => `Order ${o.number}: ${o.status} for ${o.date}.`).join(" ") : "I couldn't find an order linked to this WhatsApp number.";
    } else if (result.toolName === "checkDate") {
      text = v.ok ? `Yes, ${v.date} is open for orders.` : `Sorry, ${v.reason}`;
    } else if (result.toolName === "createDraftRequest") {
      text = `I've noted your request as ${v.number}. Our designer will review it and send a quote.`;
    }
    return [{ type: "text", text }];
  }
  const q = lastUserText(prompt).toLowerCase();
  const call = (toolName: string, input: unknown): LanguageModelV4Content[] => [{ type: "tool-call", toolCallId: `call_${toolName}`, toolName, input: JSON.stringify(input) }];
  if (/(refund|complain|allerg|gluten|nut|human|person|owner|problem)/.test(q)) return call("requestHumanReview", { reason: "Customer asked for something that needs the owner" });
  if (/(order|status|rcd-\d+|my cake)/.test(q)) return call("getMyOrders", {});
  const date = /\b(\d{4}-\d{2}-\d{2})\b/.exec(q)?.[1];
  if (date) return call("checkDate", { date });
  if (/(wedding|custom|tier|catering|event)/.test(q)) return call("createDraftRequest", { kind: /(catering|event)/.test(q) ? "catering" : "custom", description: q.slice(0, 500) });
  if (/(price|menu|cost|how much|cupcake|cake)/.test(q)) return call("getCatalogue", {});
  return [{ type: "text", text: "Hello! I can help with our menu, order status or a custom cake request. What would you like?" }];
}

export function createMockAssistantModel() {
  return new MockLanguageModelV4({
    provider: "mock",
    modelId: "assistant",
    doGenerate: async ({ prompt }) => {
      const content = decide(prompt);
      return {
        content,
        finishReason: { unified: content.some((c) => c.type === "tool-call") ? "tool-calls" : "stop", raw: undefined },
        usage,
        warnings: [],
      };
    },
    doStream: async ({ prompt }) => {
      const content = decide(prompt);
      const stream = new ReadableStream({
        start(controller) {
          for (const c of content) {
            if (c.type === "text") {
              controller.enqueue({ type: "text-start", id: "t1" });
              for (const word of c.text.split(" ")) controller.enqueue({ type: "text-delta", id: "t1", delta: `${word} ` });
              controller.enqueue({ type: "text-end", id: "t1" });
            } else if (c.type === "tool-call") {
              controller.enqueue(c);
            }
          }
          controller.enqueue({
            type: "finish",
            finishReason: { unified: content.some((c) => c.type === "tool-call") ? "tool-calls" : "stop", raw: undefined },
            usage,
          });
          controller.close();
        },
      });
      return { stream };
    },
  });
}
