import { generateText, isStepCount, type ModelMessage } from "ai";
import type { DataStore as Store } from "@/lib/db/store";
import type { LoadData } from "./tools";
import { assistantInstructions } from "./prompts";
import { getAssistantModel } from "./providers";
import { assistantTools } from "./tools";

/** Generate one assistant reply for a WhatsApp conversation (no streaming over WhatsApp). */
export async function generateAssistantReply(
  store: Store,
  input: { conversationId: string; contactId: string; gatewayKey: string | undefined; onHumanReview: (reason: string) => Promise<void>; load: LoadData },
): Promise<string> {
  const { settings, history, locale } = store.read((s) => ({
    settings: s.settings,
    locale: s.contacts.find((c) => c.id === input.contactId)?.preferredLocale ?? "en",
    history: s.messages.filter((m) => m.conversationId === input.conversationId).slice(-12),
  }));
  // Minimize personal data: only message text is sent, no phone/email.
  const messages: ModelMessage[] = history.map((m) =>
    m.direction === "in" ? { role: "user", content: m.body || "(photo)" } : { role: "assistant", content: m.body },
  );
  const result = await generateText({
    model: getAssistantModel(settings.ai.model, input.gatewayKey),
    instructions: assistantInstructions(settings, locale),
    messages,
    tools: assistantTools(input.load, { contactId: input.contactId, conversationId: input.conversationId, mode: "whatsapp", onHumanReview: input.onHumanReview }),
    stopWhen: isStepCount(settings.ai.maxStepsPerReply),
    maxOutputTokens: 400,
    abortSignal: AbortSignal.timeout(20_000),
  });
  return result.text.trim();
}
