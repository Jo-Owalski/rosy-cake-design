import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import type { DbState } from "./types";
import { seedState } from "@/fixtures/seed";
import { defaultTemplate, TEMPLATE_KEYS } from "@/lib/domain/whatsapp-templates";

/**
 * Mock-mode data store. Mutations run one at a time (a serialized transaction queue),
 * operate on a copy and are committed only if they succeed, mirroring the SQL RPCs in
 * supabase/migrations. Persisted to MOCK_DATA_DIR/mock-db.json for local demos.
 */
/**
 * What services need from storage: a consistent read and an all-or-nothing transaction. The demo
 * Store implements it over the JSON file; the Supabase unit of work (lib/db/repos/unit-of-work.ts)
 * implements it over the rows an operation needs, committed by the commit_changes SQL function.
 */
export interface DataStore {
  read<T>(fn: (s: Readonly<DbState>) => T): T;
  tx<T>(fn: (s: DbState) => T | Promise<T>): Promise<T>;
}

export class Store implements DataStore {
  private state: DbState;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(initial: DbState, private readonly file: string | null = null) {
    this.state = initial;
  }

  static fromDisk(dir: string): Store {
    const file = path.join(dir, "mock-db.json");
    if (existsSync(file)) {
      const data = JSON.parse(readFileSync(file, "utf8")) as DbState;
      if (data.version === seedState().version) return new Store(addWhatsappNumbers(addDemoFrench(data)), file);
      // Older demo schema: keep a backup, never silently discard it, then reseed.
      renameSync(file, path.join(dir, `mock-db.v${data.version ?? 1}.backup.json`));
    }
    const store = new Store(seedState(), file);
    store.persist();
    return store;
  }

  read<T>(fn: (s: Readonly<DbState>) => T): T {
    return structuredClone(fn(this.state));
  }

  tx<T>(fn: (s: DbState) => T | Promise<T>): Promise<T> {
    const run = async () => {
      const draft = structuredClone(this.state);
      const result = await fn(draft);
      this.state = draft;
      this.persist();
      return structuredClone(result);
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  reset(state: DbState) {
    this.state = state;
    this.persist();
  }

  private persist() {
    if (!this.file) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    renameSync(tmp, this.file);
  }
}

/**
 * Demo databases created before English/French existed get the seed's French text added,
 * only where a record still has the seed id and has no French yet. Nothing is overwritten or removed.
 */
export function addDemoFrench(data: DbState): DbState {
  const seed = seedState();
  if (!data.settings?.isDemoData) return data;
  const fill = <T extends { id: string; fr?: unknown }>(rows: T[] | undefined, from: T[]) => {
    for (const row of rows ?? []) {
      const src = from.find((x) => x.id === row.id);
      if (src?.fr && row.fr === undefined) row.fr = structuredClone(src.fr);
    }
  };
  fill(data.categories, seed.categories);
  fill(data.products, seed.products);
  for (const p of data.products ?? []) fill(p.variants, seed.products.find((x) => x.id === p.id)?.variants ?? []);
  fill(data.campaigns, seed.campaigns);
  if (data.settings && data.settings.fr === undefined) data.settings.fr = structuredClone(seed.settings.fr);
  return data;
}

/**
 * Contacts saved before the WhatsApp number existed: their WhatsApp number is their phone,
 * only where the field is missing (undefined). An explicit null or another number is kept.
 */
export function addWhatsappNumbers(data: DbState): DbState {
  for (const c of data.contacts ?? []) if (c.whatsappE164 === undefined) c.whatsappE164 = c.phoneE164;
  if (data.settings && data.settings.whatsappBusinessE164 === undefined) data.settings.whatsappBusinessE164 = null;
  // Template records from the names already in settings and the suggested texts (status draft).
  if (data.whatsappTemplates === undefined && data.settings?.whatsappTemplates)
    data.whatsappTemplates = TEMPLATE_KEYS.map((k) => defaultTemplate(k, data.settings.whatsappTemplates[k]));
  return data;
}
