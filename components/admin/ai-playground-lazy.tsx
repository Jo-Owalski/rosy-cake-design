"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The assistant test console pulls in the AI SDK chat client; it is loaded only when the AI tab
 * is shown, so the rest of the settings page does not wait for it.
 */
export const AiPlaygroundLazy = dynamic(() => import("./ai-playground").then((m) => m.AiPlayground), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
});
