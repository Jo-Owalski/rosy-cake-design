import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import type { DbState } from "./types";
import { seedState } from "@/fixtures/seed";

/**
 * Mock-mode data store. Mutations run one at a time (a serialized transaction queue),
 * operate on a copy and are committed only if they succeed, mirroring the SQL RPCs in
 * supabase/migrations. Persisted to MOCK_DATA_DIR/mock-db.json for local demos.
 */
export class Store {
  private state: DbState;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(initial: DbState, private readonly file: string | null = null) {
    this.state = initial;
  }

  static fromDisk(dir: string): Store {
    const file = path.join(dir, "mock-db.json");
    if (existsSync(file)) {
      const data = JSON.parse(readFileSync(file, "utf8")) as DbState;
      if (data.version === seedState().version) return new Store(data, file);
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
