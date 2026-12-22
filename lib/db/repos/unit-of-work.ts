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
  campaigns: ["id"], campaign_recipients: ["campaign_id", "contact_id"], carts: ["id"], cart_lines: ["id"], whatsapp_templates: ["key", "locale"], recipes: ["id"], digital_products: ["id"], digital_purchases: ["id"], push_subscriptions: ["id"],
  outbox_messages: ["id"],
};

export type Changes = {
  upserts: Partial<Record<TableName, Row[]>>;
  deletes: Partial<Record<TableName, Row[]>>;
  expect_orders: { id: string; updated_at: unknown }[];
  /** A reminder job claimed by another run in the meantime (attempts moved) → conflict, never a double send. */
  expect_jobs: { id: string; attempts: unknown }[];
  /** A campaign recipient whose status moved since it was read (another batch sent it) → conflict. */
  expect_recipients: { campaign_id: string; contact_id: string; status: unknown }[];
  promo_deltas: { id: string; delta: number }[];
  capacity: { dates: string[]; daily: number };
};

const keyOf = (t: TableName, r: Row) => PRIMARY_KEYS[t].map((k) => String(r[k])).join("\u0000");
const pick = (t: TableName, r: Row) => Object.fromEntries(PRIMARY_KEYS[t].map((k) => [k, r[k]]));

/** Rows to write so the database goes from `before` to `after`. Pure; unit-tested without a database. */
export function diffStates(before: DbState, after: DbState, now = new Date()): Changes {
  const b = stateToRows(before);
  const a = stateToRows(after);
  const changes: Changes = { upserts: {}, deletes: {}, expect_orders: [], expect_jobs: [], expect_recipients: [], promo_deltas: [], capacity: { dates: [], daily: after.settings?.dailyCapacity ?? 0 } };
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
      if (t === "campaign_recipients" && prev) changes.expect_recipients.push({ campaign_id: String(r.campaign_id), contact_id: String(r.contact_id), status: prev.status });
      ups.push(r);
    }
    const dels = [...old].filter(([k]) => !fresh.has(k)).map(([, r]) => pick(t, r));
    if (t === "invoices" && dels.length) throw new Error("Issued documents are immutable");
    // Promotion usage only ever moves through promo_deltas (new promotions start at the default, 0).
    if (t === "promotions") for (const r of ups) delete r.usage_count;
    // commit_changes takes the column list from the first row: give every row the same keys
    // (an optional column missing on some rows is written as null on those rows).
    const keys = new Set(ups.flatMap((r) => Object.keys(r)));
    for (const r of ups) for (const k of keys) if (!(k in r)) r[k] = null;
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
  // Orders (each with its lines, history, quotes, media, bookings, payments, refunds, documents, reminders, promotion use)
  orderIds?: string[];
  trackingHashes?: string[];
  paymentIds?: string[];
  invoiceIds?: string[];
  allOrders?: boolean;
  /** Orders of every loaded contact (e.g. "my orders" for the WhatsApp assistant). */
  contactOrders?: boolean;
  /** Reminder jobs due on or before this local date (cron), with their orders. */
  dueRemindersOn?: string;
  /** Bookings on these dates, so capacity can be checked. */
  dates?: string[];
  promoCodes?: string[];
  allPromotions?: boolean;
  // Customers (each with tags, consent and suppressions)
  contactIds?: string[];
  contactNumbers?: string[];
  contactEmails?: string[];
  allContacts?: boolean;
  // Conversations
  conversationIds?: string[];
  /** Every conversation, with its messages unless "without-messages". */
  allConversations?: boolean | "without-messages";
  /** The conversation of each loaded contact; with messages only when "with-messages". */
  contactConversations?: boolean | "with-messages";
  /** Messages and campaign recipients with these WhatsApp message ids (delivery statuses, echoes). */
  providerMessageIds?: string[];
  // Everything else
  allCampaigns?: boolean;
  catalogue?: boolean;
  credentials?: boolean;
  whatsappTemplates?: boolean;
  recipes?: boolean;
  digital?: boolean;
  pushSubscriptions?: boolean;
  cartIds?: string[];
  webhookKeys?: string[];
  audit?: boolean;
  outbox?: boolean;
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
  const where = (table: TableName, column: string, values: unknown[]) => (values.length ? selectIn(db, table, column, values) : Promise.resolve([]));
  const t: Tables = emptyTables();
  const add = (table: TableName, rows: Row[]) => {
    const seen = new Set(t[table].map((r) => keyOf(table, r)));
    for (const r of rows) {
      if (seen.has(keyOf(table, r))) continue;
      t[table].push(r);
      seen.add(keyOf(table, r));
    }
  };
  const ids = (table: TableName, col = "id") => t[table].map((r) => String(r[col]));
  const ORDER_CHILDREN: TableName[] = ["order_items", "order_media", "order_history", "quotes", "reservations", "payments", "refunds", "invoices", "reminder_jobs", "promotion_redemptions"];
  const loadedOrders = new Set<string>();
  /** Orders with every row that belongs to them (whole tables when all orders are wanted). */
  const addOrders = async (rows: Row[], all = false) => {
    add("orders", rows);
    const fresh = rows.map((o) => String(o.id)).filter((id) => !loadedOrders.has(id));
    fresh.forEach((id) => loadedOrders.add(id));
    if (!fresh.length) return;
    const children = await Promise.all(ORDER_CHILDREN.map((c) => (all ? run(c) : where(c, "order_id", fresh))));
    ORDER_CHILDREN.forEach((c, i) => add(c, children[i]));
  };

  // Always: settings and counters (tiny).
  const [settingsRows, counterRows] = await Promise.all([run("business_settings"), run("app_counters")]);
  add("business_settings", settingsRows);
  add("app_counters", counterRows);

  // Whole areas on request.
  if (scope.catalogue) for (const c of ["categories", "products", "variants", "product_media"] as TableName[]) add(c, await run(c));
  if (scope.credentials) add("encrypted_credentials", await run("encrypted_credentials"));
  if (scope.whatsappTemplates) add("whatsapp_templates", await run("whatsapp_templates"));
  if (scope.recipes) add("recipes", await run("recipes"));
  if (scope.digital) for (const c of ["digital_products", "digital_purchases"] as TableName[]) add(c, await run(c));
  if (scope.pushSubscriptions) add("push_subscriptions", await run("push_subscriptions"));
  if (scope.allPromotions) add("promotions", await run("promotions"));
  if (scope.allCampaigns) {
    add("campaigns", await run("campaigns"));
    add("campaign_recipients", await run("campaign_recipients"));
  }
  if (scope.audit) add("audit_events", await run("audit_events"));
  if (scope.outbox) add("outbox_messages", await run("outbox_messages"));
  if (scope.webhookKeys?.length) add("webhook_events", await where("webhook_events", "key", scope.webhookKeys));
  if (scope.cartIds?.length) {
    add("carts", await where("carts", "id", scope.cartIds));
    add("cart_lines", await where("cart_lines", "cart_id", scope.cartIds));
  }

  // Messages by WhatsApp id (statuses, echoes) and the campaign recipients they belong to.
  if (scope.providerMessageIds?.length) {
    add("messages", await where("messages", "provider_message_id", scope.providerMessageIds));
    add("campaign_recipients", await where("campaign_recipients", "provider_message_id", scope.providerMessageIds));
  }

  // Conversations asked for directly (with their messages).
  if (scope.allConversations) {
    add("conversations", await run("conversations"));
    if (scope.allConversations !== "without-messages") add("messages", await run("messages"));
  } else if (scope.conversationIds?.length) {
    add("conversations", await where("conversations", "id", scope.conversationIds));
    add("messages", await where("messages", "conversation_id", scope.conversationIds));
  }

  // Orders asked for directly.
  if (scope.allOrders) await addOrders(await run("orders"), true);
  let orderIds = [...(scope.orderIds ?? [])];
  if (scope.dueRemindersOn) orderIds.push(...(await run("reminder_jobs", (q) => q.lte("send_on", scope.dueRemindersOn).in("status", ["pending", "failed", "claimed"]))).map((j) => String(j.order_id)));
  if (scope.invoiceIds?.length) orderIds.push(...(await where("invoices", "id", scope.invoiceIds)).map((r) => String(r.order_id)));
  if (scope.paymentIds?.length) orderIds.push(...(await where("payments", "id", scope.paymentIds)).map((r) => String(r.order_id)));
  orderIds = uniq(orderIds).filter((id) => !loadedOrders.has(id));
  if (orderIds.length) await addOrders(await where("orders", "id", orderIds));
  if (scope.trackingHashes?.length) await addOrders(await where("orders", "tracking_token_hash", scope.trackingHashes));

  // Customers: asked for, found by number or email, or linked to what is loaded.
  if (scope.allContacts) add("contacts", await run("contacts"));
  add("contacts", await where("contacts", "phone_e164", uniq(scope.contactNumbers ?? []).filter(Boolean)));
  add("contacts", await where("contacts", "whatsapp_e164", uniq(scope.contactNumbers ?? []).filter(Boolean)));
  add("contacts", await where("contacts", "email", uniq(scope.contactEmails ?? []).filter(Boolean)));
  const linked = [...(scope.contactIds ?? []), ...ids("orders", "contact_id"), ...ids("conversations", "contact_id"), ...ids("campaign_recipients", "contact_id")];
  add("contacts", await where("contacts", "id", uniq(linked).filter((id) => !ids("contacts").includes(id))));

  // Second pass, from the customers: their orders and conversations.
  if (scope.contactOrders) await addOrders((await where("orders", "contact_id", ids("contacts"))).filter((o) => !loadedOrders.has(String(o.id))));
  if (scope.contactConversations) {
    const convs = await where("conversations", "contact_id", ids("contacts"));
    add("conversations", convs);
    if (scope.contactConversations === "with-messages") add("messages", await where("messages", "conversation_id", convs.map((c) => String(c.id))));
  }

  // Tags, consent and suppressions of every loaded customer.
  for (const c of ["contact_tags", "consent_events", "suppressions"] as TableName[]) add(c, scope.allContacts ? await run(c) : await where(c, "contact_id", ids("contacts")));

  // Capacity: every booking on the dates the operation may book or re-book.
  add("reservations", await where("reservations", "local_date", uniq([...(scope.dates ?? []), ...ids("orders", "requested_date"), ...ids("reservations", "local_date")])));

  // Promotions by code (case-insensitive) or used by the loaded orders.
  for (const code of uniq(scope.promoCodes ?? []).filter(Boolean)) add("promotions", await run("promotions", (q) => q.ilike("code", code.replace(/[%_\\]/g, "\\$&"))));
  add("promotions", await where("promotions", "id", uniq(t.orders.map((o) => o.promotion_id).filter(Boolean) as string[])));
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
