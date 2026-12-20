import { z } from "zod";
import { allowedModelIds } from "@/lib/ai/models";

/** Validated AI settings: unknown models are rejected (approved registry only). */
export const aiSettingsSchema = z.object({
  model: z.string().refine((m) => allowedModelIds.has(m), { message: "Model is not in the approved registry" }),
  instructions: z.string().max(6000),
  businessFacts: z.string().max(8000),
  enabled: z.boolean(),
  maxStepsPerReply: z.coerce.number().int().min(1).max(8),
  maxRepliesPerConversationPerDay: z.coerce.number().int().min(1).max(200),
});
