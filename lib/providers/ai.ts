import { z } from "zod";

/** Validated registry: the owner picks provider/model in settings; unknown values are rejected. */
export const AI_REGISTRY = {
  mock: ["mock-assistant"],
  anthropic: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"],
} as const;

export const aiSettingsSchema = z
  .object({
    provider: z.enum(["mock", "anthropic"]),
    model: z.string().min(1).max(80),
    instructions: z.string().max(4000),
    enabled: z.boolean(),
  })
  .refine((v) => (AI_REGISTRY[v.provider] as readonly string[]).includes(v.model), { message: "Model is not in the approved registry", path: ["model"] });
