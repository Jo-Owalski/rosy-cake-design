import "server-only";
import path from "node:path";
import { env } from "@/lib/config/env";
import { Store } from "./store";

const g = globalThis as unknown as { __rosyStore?: Store };

/**
 * Returns the data store. Mock mode uses the local JSON store. Live mode will use the
 * Supabase repository (schema in supabase/migrations) — not wired yet, see TASKS.md.
 */
export function getStore(): Store {
  const e = env();
  if (e.APP_MODE === "live") {
    throw new Error("Supabase repository is not implemented yet. Run with APP_MODE=mock (see TASKS.md).");
  }
  if (!g.__rosyStore) g.__rosyStore = Store.fromDisk(path.resolve(/*turbopackIgnore: true*/ process.cwd(), e.MOCK_DATA_DIR));
  return g.__rosyStore;
}
