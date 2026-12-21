import type { SupabaseClient } from "@supabase/supabase-js";
import type { DataStore } from "@/lib/db/store";
import type { DbState } from "@/lib/db/types";
import { emptyTables, rowsToState, stateToRows, TABLES, type Row, type TableName, type Tables } from "@/lib/db/supabase/mapping";
import { DomainError } from "@/lib/services/common";

/**
 * Unit of work for operations that touch several tables (orders, quotes, payments, refunds,
 * documents, reminders…). Load only the rows the operation needs (a Scope), run the existing,
 * tested business rules on them, then commit the changed rows in one call to the commit_changes
 * SQL function, which re-checks concurrency, capacity and promotion limits inside the database.
 */

/** Primary keys, the same as in supabase/migrations/20261221130000_commit_changes.sql. */
export const PRIMARY_KEYS: Record<TableName, string[]> = {
  business_settings: ["id"], app_counters: ["key"], encrypted_credentials: ["id"], audit_events: ["id"], categories: ["id"], products: ["id"],
  variants: ["id"], product_media: ["id"], contacts: ["id"], contact_tags: ["contact_id", "tag"], consent_events: ["id"],
  suppressions: ["contact_id", "channel"], promotions: ["id"], promotion_redemptions: ["promotion_id", "order_id"], orders: ["id"],
  order_items: ["id"], order_media: ["id"], order_history: ["order_id", "seq"], quotes: ["id"], reservations: ["id"], payments: ["id"],
  refunds: ["id"], invoices: ["id"], reminder_jobs: ["id"], webhook_events: ["key"], conversations: ["id"], messages: ["id"],
  campaigns: ["id"], campaign_recipients: ["campaign_id", "contact_id"], carts: ["id"], cart_lines: ["id"], whatsapp_templates: ["key", "locale"],
  outbox_messages: ["id"],
};

export type Changes = {
  upserts: Partial<Record<TableName, Row[]>>;
  deletes: Partial<Record<TableName, Row[]>>;
  expect_orders: { id: string; updated_at: unknown }[];
  /** A reminder job claimed by another run in the meantime (attempts moved) → conflict, never a double send. */
  expect_jobs: { id: string; attempts: unknown }[];
  promo_deltas: { id: string; delta: number }[];
  capacity: { dates: string[]; daily: number };
};

const keyOf = (t: TableName, r: Row) => PRIMARY_KEYS[t].map((k) => String(r[k])).join("\u0000");
const pick = (t: TableName, r: Row) => Object.fromEntries(PRIMARY_KEYS[t].map((k) => [k, r[k]]));

/** Rows to write so the database goes from `before` to `after`. Pure; unit-tested without a database. */
export function diffStates(before: DbState, after: DbState, now = new Date()): Changes {
  const b = stateToRows(before);
  const a = stateToRows(after);
  const changes: Changes = { upserts: {}, deletes: {}, expect_orders: [], expect_jobs: [], promo_deltas: [], capacity: { dates: [], daily: after.settings?.dailyCapacity ?? 0 } };
  for (const t of TABLES) {
    const old = new Map(b[t].map((r) => [keyOf(t, r), r]));
    const fresh = new Map(a[t].map((r) => [keyOf(t, r), r]));
    const ups: Row[] = [];
    for (const [k, r] of fresh) {
      const prev = old.get(k);
      if (prev && JSON.stringify(prev) === JSON.stringify(r)) continue;
      if (t === "promotions" && prev) {
        const delta = Number(r.usage_count) - Number(prev.usage_count);
        if (delta) changes.promo_deltas.push({ id: String(r.id), delta });
        const { usage_count: _new, ...restNew } = r;
        const { usage_count: _old, ...restOld } = prev;
        void _new;
        void _old;
        if (JSON.stringify(restNew) === JSON.stringify(restOld)) continue;
        ups.push(restNew);
        continue;
      }
      if (t === "invoices" && prev) throw new Error("Issued documents are immutable");
      if (t === "reminder_jobs" && prev) changes.expect_jobs.push({ id: String(r.id), attempts: prev.attempts });
      ups.push(r);
    }
    const dels = [...old].filter(([k]) => !fresh.has(k)).map(([, r]) => pick(t, r));
    if (t === "invoices" && dels.length) throw new Error("Issued documents are immutable");
    if (ups.length) changes.upserts[t] = ups;
    if (dels.length) changes.deletes[t] = dels;
  }
  // An order counts as changed when it, or any row that belongs to it (history, payments, quotes…),
  // changed: its updated_at is the version the database compares, and it always moves forward, so
  // two requests that both read the same order can never both commit.
  const touched = new Set<string>();
  for (const [t, rows] of [...Object.entries(changes.upserts), ...Object.entries(changes.deletes)] as [TableName, Row[]][]) {
    if (t === "orders") rows.forEach((r) => touched.add(String(r.id)));
    else if (t !== "promotion_redemptions") rows.forEach((r) => r.order_id != null && touched.add(String(r.order_id)));
  }
  const oldOrders = new Map(b.orders.map((o) => [String(o.id), o]));
  const newOrders = new Map(a.orders.map((o) => [String(o.id), o]));
  const orderUps = new Map((changes.upserts.orders ?? []).map((o) => [String(o.id), o]));
  for (const id of touched) {
    const prev = oldOrders.get(id);
    const next = orderUps.get(id) ?? newOrders.get(id);
    if (!prev || !next) continue; // new order (nothing to compare) or deleted
    changes.expect_orders.push({ id, updated_at: prev.updated_at });
    const prevMs = Date.parse(String(prev.updated_at));
    const nextMs = Date.parse(String(next.updated_at));
    const bumped = Math.max(now.getTime(), nextMs, prevMs + 1);
    orderUps.set(id, { ...next, updated_at: new Date(bumped).toISOString() });
  }
  if (orderUps.size) changes.upserts.orders = [...orderUps.values()];
  changes.capacity.dates = [...new Set((changes.upserts.reservations ?? []).map((r) => String(r.local_date)))].sort();
  return changes;
}

const isEmpty = (c: Changes) => !Object.keys(c.upserts).length && !Object.keys(c.deletes).length && !c.promo_deltas.length;

/** What an operation needs to see. Everything else is left out of the loaded state. */
export type Scope = {
  orderIds?: string[];
  trackingHashes?: string[];
  allOrders?: boolean;
  /** Reservations on these dates are loaded so capacity can be checked. */
  dates?: string[];
  paymentIds?: string[];
  invoiceIds?: string[];
  promoCodes?: string[];
  allPromotions?: boolean;
  contactIds?: string[];
  contactNumbers?: string[];
  contactEmails?: string[];
  webhookKeys?: string[];
  catalogue?: boolean;
  allContacts?: boolean;
  conversationIds?: string[];
  allConversations?: boolean;
  /** The conversation of each loaded contact (without its messages), e.g. to link to it. */
  contactConversations?: boolean;
  allCampaigns?: boolean;
  credentials?: boolean;
  whatsappTemplates?: boolean;
  cartIds?: string[];
  /** Reminder jobs due on or before this local date (cron), with their orders. */
  dueRemindersOn?: string;
};

export type Query = PromiseLike<{ data: Row[] | null; error: { message: string } | null }> & {
  eq(column: string, value: unknown): Query;
  in(column: string, values: unknown[]): Query;
  ilike(column: string, pattern: string): Query;
  lte(column: string, value: unknown): Query;
  order(column: string): Query;
  range(from: number, to: number): Query;
};

/** PostgREST returns at most 1000 rows per request: read in ordered pages. */
const PAGE = 1000;

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** Every row of a (filtered) select, in pages ordered by primary key. */
export async function selectAll(db: SupabaseClient, table: TableName, refine: (q: Query) => Query = (q) => q): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = refine(db.from(table).select("*") as unknown as Query);
    for (const k of PRIMARY_KEYS[table]) q = q.order(k);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(`Supabase ${table}: ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return out;
  }
}

/** Rows whose column is in a list; .in() goes in the URL, so long lists are sent in chunks. */
export async function selectIn(db: SupabaseClient, table: TableName, column: string, values: unknown[]): Promise<Row[]> {
  const out: Row[] = [];
  const list = uniq(values);
  for (let i = 0; i < list.length; i += 100) out.push(...(await selectAll(db, table, (q) => q.in(column, list.slice(i, i + 100)))));
  return out;
}

/** Loads the rows a scope needs into a DbState (with settings and counters always present). */
export async function loadScope(db: SupabaseClient, scope: Scope): Promise<DbState> {
  const run = (table: TableName, refine?: (q: Query) => Query) => selectAll(db, table, refine);
  const where = (table: TableName, column: string, values: unknown[]) => selectIn(db, table, column, values);
  const t: Tables = emptyTables();
  const add = (table: TableName, rows: Row[]) => {
    const seen = new Set(t[table].map((r) => keyOf(table, r)));
    for (const r of rows) {
      if (seen.has(keyOf(table, r))) continue;
      t[table].push(r);
      seen.add(keyOf(table, r));
    }
  };

  add("business_settings", await run("business_settings"));
  add("app_counters", await run("app_counters"));
  if (scope.catalogue) {
    add("categories", await run("categories"));
    add("products", await run("products"));
    add("variants", await run("variants"));
    add("product_media", await run("product_media"));
  }

  if (scope.credentials) add("encrypted_credentials", await run("encrypted_credentials"));
  if (scope.whatsappTemplates) add("whatsapp_templates", await run("whatsapp_templates"));
  if (scope.cartIds?.length) {
    add("carts", await where("carts", "id", scope.cartIds));
    add("cart_lines", await where("cart_lines", "cart_id", scope.cartIds));
  }
  if (scope.allCampaigns) {
    add("campaigns", await run("campaigns"));
    add("campaign_recipients", await run("campaign_recipients"));
  }
  const convs = scope.allConversations
    ? await run("conversations")
    : scope.conversationIds?.length ? await where("conversations", "id", scope.conversationIds) : [];
  add("conversations", convs);
  if (t.conversations.length) add("messages", await where("messages", "conversation_id", t.conversations.map((c) => String(c.id))));

  // Orders: by id, tracking link, payment, due reminder, or all.
  let orderIds = uniq(scope.orderIds ?? []);
  if (scope.dueRemindersOn) {
    const due = await run("reminder_jobs", (q) => q.lte("send_on", scope.dueRemindersOn).in("status", ["pending", "failed", "claimed"]));
    orderIds = uniq([...orderIds, ...due.map((j) => String(j.order_id))]);
  }
  if (scope.invoiceIds?.length) orderIds = uniq([...orderIds, ...(await where("invoices", "id", scope.invoiceIds)).map((p) => String(p.order_id))]);
  if (scope.paymentIds?.length) orderIds = uniq([...orderIds, ...(await where("payments", "id", scope.paymentIds)).map((p) => String(p.order_id))]);
  const orders = scope.allOrders
    ? await run("orders")
    : [
        ...(orderIds.length ? await where("orders", "id", orderIds) : []),
        ...(scope.trackingHashes?.length ? await where("orders", "tracking_token_hash", scope.trackingHashes) : []),
      ];
  add("orders", orders);
  const ids = t.orders.map((o) => String(o.id));
  if (ids.length) {
    const byOrder = (table: TableName) => (scope.allOrders ? run(table) : where(table, "order_id", ids));
    const [items, media, history, quotes, res, pay, ref, inv, jobs, red] = await Promise.all(
      (["order_items", "order_media", "order_history", "quotes", "reservations", "payments", "refunds", "invoices", "reminder_jobs", "promotion_redemptions"] as TableName[]).map(byOrder),
    );
    add("order_items", items); add("order_media", media); add("order_history", history); add("quotes", quotes); add("reservations", res);
    add("payments", pay); add("refunds", ref); add("invoices", inv); add("reminder_jobs", jobs); add("promotion_redemptions", red);
  }

  // Capacity: every reservation on the dates the operation may book or re-book.
  const dates = uniq([...(scope.dates ?? []), ...t.orders.map((o) => String(o.requested_date)), ...t.reservations.map((r) => String(r.local_date))]);
  if (dates.length) add("reservations", await where("reservations", "local_date", dates));

  // Promotions by code (case-insensitive) or by the orders that used them.
  if (scope.allPromotions) add("promotions", await run("promotions"));
  for (const code of uniq(scope.promoCodes ?? []).filter(Boolean)) add("promotions", await run("promotions", (q) => q.ilike("code", code.replace(/[%_\\]/g, "\\$&"))));
  const promoIds = uniq(t.orders.map((o) => o.promotion_id).filter(Boolean) as string[]);
  if (promoIds.length) add("promotions", await where("promotions", "id", promoIds));

  // Contacts: of the loaded orders, by id, or by number / email (to find an existing customer).
  if (scope.allContacts) add("contacts", await run("contacts"));
  const contactIds = uniq([...(scope.contactIds ?? []), ...t.orders.map((o) => String(o.contact_id)), ...t.conversations.map((c) => String(c.contact_id)), ...t.campaign_recipients.map((r) => String(r.contact_id))]);
  if (contactIds.length) add("contacts", await where("contacts", "id", contactIds));
  const numbers = uniq(scope.contactNumbers ?? []).filter(Boolean);
  if (numbers.length) {
    add("contacts", await where("contacts", "phone_e164", numbers));
    add("contacts", await where("contacts", "whatsapp_e164", numbers));
  }
  const emails = uniq(scope.contactEmails ?? []).filter(Boolean);
  if (emails.length) add("contacts", await where("contacts", "email", emails));
  const cids = t.contacts.map((c) => String(c.id));
  if (cids.length) {
    add("contact_tags", await where("contact_tags", "contact_id", cids));
    add("consent_events", await where("consent_events", "contact_id", cids));
    add("suppressions", await where("suppressions", "contact_id", cids));
  }
  if (scope.contactConversations && cids.length) add("conversations", await where("conversations", "contact_id", cids));
  if (scope.webhookKeys?.length) add("webhook_events", await where("webhook_events", "key", scope.webhookKeys));
  return rowsToState(t);
}

const retryable = (e: { code?: string; message?: string }) => e.code === "40001" || e.code === "23505" || /conflict/.test(e.message ?? "");

/** Turns database invariant errors into the messages the app already shows. */
function domainError(e: { message?: string }): Error {
  if (/capacity_full/.test(e.message ?? "")) return new DomainError("That date is fully booked. Please choose another date.", "capacity");
  if (/promotion_limit/.test(e.message ?? "")) return new DomainError("This promotion is no longer available.", "promo");
  return new Error(`Supabase commit_changes: ${e.message ?? "failed"}`);
}

/**
 * A DataStore over one scope. read() sees the loaded rows; tx() runs the rules, commits the diff
 * atomically, and on a concurrency conflict reloads and runs the rules again (up to 3 times).
 */
export async function scopedStore(db: SupabaseClient, scope: Scope): Promise<DataStore> {
  let state = await loadScope(db, scope);
  return {
    read: (fn) => structuredClone(fn(state)),
    async tx(fn) {
      for (let attempt = 1; ; attempt++) {
        const draft = structuredClone(state);
        const result = await fn(draft);
        const changes = diffStates(state, draft);
        if (isEmpty(changes)) return structuredClone(result);
        const { error } = await db.rpc("commit_changes", { p: changes });
        if (!error) {
          // Keep the versions the database now holds, so a second tx() on this store does not conflict.
          for (const o of changes.upserts.orders ?? []) {
            const d = draft.orders.find((x) => x.id === o.id);
            if (d) d.updatedAt = String(o.updated_at);
          }
          state = draft;
          return structuredClone(result);
        }
        if (retryable(error) && attempt < 3) {
          state = await loadScope(db, scope);
          continue;
        }
        if (retryable(error)) throw new DomainError("Someone else changed this at the same time. Please try again.", "conflict");
        throw domainError(error);
      }
    },
  };
}
