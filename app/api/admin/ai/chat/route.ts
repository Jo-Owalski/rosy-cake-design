// Portions adapted from vercel/ai-chatbot app/(chat)/api/chat/route.ts
// Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0.
// Changes: owner-only sandbox, no persistence, approved model registry, bounded steps.
import { convertToModelMessages, isStepCount, streamText, type UIMessage } from "ai";
import { getAdmin } from "@/lib/auth/admin";
import { storeFor } from "@/lib/db/repos";
import { assistantInstructions } from "@/lib/ai/prompts";
import { getAssistantModel } from "@/lib/ai/providers";
import { assistantTools } from "@/lib/ai/tools";
import { credential } from "@/lib/providers";
import { rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;

/** Owner playground: try the assistant with the saved settings. Tools run in sandbox mode (no writes). */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!rateLimit(`ai-playground:${admin.id}`, 20, 60_000)) return Response.json({ error: "Slow down a little." }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { messages?: UIMessage[] } | null;
  const messages = (body?.messages ?? []).slice(-12);
  if (!messages.length) return Response.json({ error: "No messages" }, { status: 400 });
  const settings = (await storeFor({})).read((s) => s.settings);
  const result = streamText({
    model: getAssistantModel(settings.ai.model, await credential("AI_GATEWAY_API_KEY")),
    instructions: assistantInstructions(settings),
    messages: await convertToModelMessages(messages),
    tools: assistantTools(storeFor, { contactId: "sandbox", conversationId: "sandbox", mode: "sandbox", onHumanReview: async () => {} }),
    stopWhen: isStepCount(settings.ai.maxStepsPerReply),
    maxOutputTokens: 400,
    abortSignal: AbortSignal.timeout(25_000),
  });
  return result.toUIMessageStreamResponse({ onError: () => "The assistant could not answer. Check the model and AI Gateway key." });
}
