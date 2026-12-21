import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyTables, type Row, type TableName, type Tables } from "@/lib/db/supabase/mapping";
import { PRIMARY_KEYS, type Changes } from "@/lib/db/repos/unit-of-work";

/**
 * In-memory stand-in for the Supabase client, for tests only: the select filters the repositories
 * use, the 1000-row page cap, and commit_changes with the same rules as the SQL function
 * (concurrency, promotion limits, capacity, counters only forward, documents insert-only).
 * It is NOT the real database: the SQL itself is checked by the dry run and by live tests later.
 */
export function fakeSupabase(initial: Tables) {
  const tables: Tables = structuredClone(initial);
  const calls = { selects: 0, commits: 0 };
  let beforeCommit: (() => void) | null = null;
  const key = (t: TableName, r: Row) => PRIMARY_KEYS[t].map((k) => String(r[k])).join("\u0000");

  function query(table: TableName) {
    const filters: ((r: Row) => boolean)[] = [];
    let range: [number, number] | null = null;
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      in: (c: string, vs: unknown[]) => {
        if (vs.length > 100) throw new Error("URL too long in test: .in() with more than 100 values");
        filters.push((r) => vs.includes(r[c]));
        return q;
      },
      ilike: (c: string, p: string) => (filters.push((r) => String(r[c] ?? "").toLowerCase() === p.replace(/\\(.)/g, "$1").toLowerCase()), q),
      lte: (c: string, v: unknown) => (filters.push((r) => String(r[c]) <= String(v)), q),
      order: () => q,
      range: (a: number, b: number) => ((range = [a, b]), q),
      then(resolve: (v: { data: Row[]; error: null }) => unknown) {
        calls.selects++;
        const all = tables[table].filter((r) => filters.every((f) => f(r))).map((r) => structuredClone(r));
        const [a, b] = range ?? [0, 999];
        return Promise.resolve({ data: all.slice(a, Math.min(b, a + 999) + 1), error: null }).then(resolve);
      },
    };
    return q;
  }

  function commit(p: Changes): { error: { code: string; message: string } | null } {
    beforeCommit?.();
    beforeCommit = null;
    calls.commits++;
    const snapshot = structuredClone(tables);
    const fail = (code: string, message: string) => (Object.assign(tables, snapshot), { error: { code, message } });
    for (const e of p.expect_orders) if (!tables.orders.some((o) => o.id === e.id && o.updated_at === e.updated_at)) return fail("40001", "conflict");
    for (const e of p.expect_jobs) if (!tables.reminder_jobs.some((j) => j.id === e.id && j.attempts === e.attempts)) return fail("40001", "conflict");
    for (const e of p.expect_recipients) if (!tables.campaign_recipients.some((r) => r.campaign_id === e.campaign_id && r.contact_id === e.contact_id && r.status === e.status)) return fail("40001", "conflict");
    for (const d of p.promo_deltas) {
      const promo = tables.promotions.find((x) => x.id === d.id);
      if (!promo || (promo.usage_limit != null && Number(promo.usage_count) + d.delta > Number(promo.usage_limit))) return fail("P0001", "promotion_limit");
      promo.usage_count = Number(promo.usage_count) + d.delta;
    }
    for (const [t, rows] of Object.entries(p.deletes) as [TableName, Row[]][]) {
      const gone = new Set(rows.map((r) => key(t, r)));
      tables[t] = tables[t].filter((r) => !gone.has(key(t, r)));
    }
    for (const [t, rows] of Object.entries(p.upserts) as [TableName, Row[]][]) {
      for (const r of rows) {
        const i = tables[t].findIndex((x) => key(t, x) === key(t, r));
        if (i < 0) tables[t].push(structuredClone(r));
        else if (t === "invoices") continue;
        else if (t === "app_counters") tables[t][i].value = Math.max(Number(tables[t][i].value), Number(r.value));
        else tables[t][i] = { ...tables[t][i], ...structuredClone(r) };
      }
    }
    const numbers = tables.orders.map((o) => o.number);
    if (new Set(numbers).size !== numbers.length) return fail("23505", "duplicate order number");
    for (const d of p.capacity.dates) {
      const booked = tables.reservations
        .filter((r) => r.local_date === d && !r.released && (r.expires_at == null || new Date(String(r.expires_at)) > new Date()))
        .reduce((n, r) => n + Number(r.units), 0);
      if (booked > p.capacity.daily) return fail("P0001", "capacity_full");
    }
    return { error: null };
  }

  const client = {
    from: (t: string) => query(t as TableName),
    rpc: async (fn: string, args: { p: Changes }) => {
      if (fn !== "commit_changes") throw new Error(`fake: unknown function ${fn}`);
      return commit(args.p);
    },
  } as unknown as SupabaseClient;
  return { client, tables, calls, onNextCommit: (fn: () => void) => void (beforeCommit = fn), empty: emptyTables };
}
