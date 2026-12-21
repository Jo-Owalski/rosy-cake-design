import "server-only";
import { env } from "@/lib/config/env";
import { getStore } from "@/lib/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { createMockRepos } from "./mock";
import { createSupabaseRepos } from "./supabase";
import type { Repos } from "./types";

const g = globalThis as unknown as { __rosyRepos?: Repos };

/** Repositories for the current mode: Supabase when APP_MODE=live, the demo JSON store otherwise. */
export function getRepos(): Repos {
  if (env().APP_MODE === "live") return createSupabaseRepos(createAdminClient());
  g.__rosyRepos ??= createMockRepos(getStore());
  return g.__rosyRepos;
}

export type { Repos, CatalogueRepo, AuditEntry } from "./types";

/** For pages: opts the route into per-request rendering (like readState) before reading data. */
export async function pageRepos(): Promise<Repos> {
  const { connection } = await import("next/server");
  await connection();
  return getRepos();
}
