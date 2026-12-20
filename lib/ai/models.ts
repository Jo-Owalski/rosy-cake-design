/**
 * Approved model registry (pattern from vercel/ai-chatbot lib/ai/models.ts).
 * Models are reached through the Vercel AI Gateway with "provider/model" ids, so the
 * owner can switch provider/model in Admin → Settings without code changes.
 * IDs must be re-verified against the Gateway model list before enabling live AI.
 */
export type AssistantModel = { id: string; name: string; provider: string; description: string };

export const MOCK_MODEL_ID = "mock/assistant";

export const assistantModels: AssistantModel[] = [
  { id: MOCK_MODEL_ID, name: "Mock assistant (no API calls)", provider: "mock", description: "Deterministic demo replies; safe default" },
  { id: "anthropic/claude-haiku-5-5", name: "Claude Haiku 5.5", provider: "anthropic", description: "Fast, low cost" },
  { id: "anthropic/claude-sonnet-5-5", name: "Claude Sonnet 5.5", provider: "anthropic", description: "Balanced quality" },
];

export const allowedModelIds = new Set(assistantModels.map((m) => m.id));
