import { createGateway, type LanguageModel } from "ai";
import { MOCK_MODEL_ID } from "./models";
import { createMockAssistantModel } from "./mock-model";

/**
 * Provider abstraction (pattern from vercel/ai-chatbot lib/ai/providers.ts):
 * the Vercel AI Gateway serves "provider/model" ids; the mock model is used for
 * demo mode, tests, or when no AI_GATEWAY_API_KEY is configured.
 */
export function getAssistantModel(modelId: string, gatewayKey: string | undefined): LanguageModel {
  if (modelId === MOCK_MODEL_ID || !gatewayKey) return createMockAssistantModel();
  return createGateway({ apiKey: gatewayKey }).languageModel(modelId);
}
