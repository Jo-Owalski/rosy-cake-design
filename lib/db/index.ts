import "server-only";
import path from "node:path";
import { env } from "@/lib/config/env";
import { Store } from "./store";

const g = globalThis as unknown as { __rosyStore?: Store };

/**
 * The demo JSON store (mock mode only). App code reads and writes through lib/db/repos
 * (getRepos, storeFor), which use Supabase in live mode; this is never used there.
 */
export function getStore(): Store {
  const e = env();
  if (e.APP_MODE === "live") {
    throw new Error("The demo JSON store is not used in live mode: data goes through lib/db/repos (Supabase).");
  }
  if (!g.__rosyStore) g.__rosyStore = Store.fromDisk(path.resolve(/*turbopackIgnore: true*/ process.cwd(), e.MOCK_DATA_DIR));
  return g.__rosyStore;
}
