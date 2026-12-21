import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyState, emptyTables, rowsToState, stateToRows, type Row } from "@/lib/db/supabase/mapping";
import { newId } from "@/lib/services/common";
import type { AuditEntry, Repos } from "./types";

/**
 * Supabase implementation. Server-only: built with the secret key (createAdminClient), never in the
 * browser. Reads are targeted selects; writes go through the SQL functions in supabase/migrations
 * so each one is all-or-nothing.
 */
export function createSupabaseRepos(db: SupabaseClient): Repos {
  /** Minimal shape of a PostgREST select used here (filters chain, then await). */
  type Query = PromiseLike<{ data: Row[] | null; error: { message: string } | null }> & {
    eq(column: string, value: unknown): Query;
    in(column: string, values: unknown[]): Query;
  };
  const rows = async (table: string, refine: (q: Query) => Query = (q) => q) => {
    const { data, error } = await refine(db.from(table).select("*") as unknown as Query);
    if (error) throw new Error(`Supabase ${table}: ${error.message}`);
    return data ?? [];
  };
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { error } = await db.rpc(fn, args);
    if (error) throw new Error(`Supabase ${fn}: ${error.message}`);
  };
  const auditRow = (a: AuditEntry) => ({ id: newId("aud"), at: new Date().toISOString(), actor: a.actor, action: a.action, target: a.target, meta: a.meta ?? {} });

  async function products(filter?: { column: "id" | "slug"; value: string }) {
    const productRows = await rows("products", filter ? (q) => q.eq(filter.column, filter.value) : undefined);
    if (!productRows.length) return [];
    const ids = productRows.map((p) => p.id as string);
    const inIds = (q: Query) => q.in("product_id", ids);
    const [variants, media] = await Promise.all([rows("variants", inIds), rows("product_media", inIds)]);
    return rowsToState({ ...emptyTables(), products: productRows, variants, product_media: media }).products;
  }

  async function contacts(filter?: { id: string }) {
    const contactRows = await rows("contacts", filter ? (q) => q.eq("id", filter.id) : undefined);
    if (!contactRows.length) return [];
    const tags = await rows("contact_tags", filter ? (q) => q.eq("contact_id", filter.id) : undefined);
    return rowsToState({ ...emptyTables(), contacts: contactRows, contact_tags: tags }).contacts;
  }
  const contactRowsOf = (list: Parameters<Repos["contacts"]["insertContacts"]>[0]) => {
    const t = stateToRows({ ...emptyState(), contacts: list });
    return { contacts: t.contacts, tags: t.contact_tags };
  };

  return {
    catalogue: {
      async listCategories() {
        return rowsToState({ ...emptyTables(), categories: await rows("categories") }).categories;
      },
      listProducts: () => products(),
      async getProduct(id) {
        return (await products({ column: "id", value: id }))[0] ?? null;
      },
      async getProductBySlug(slug) {
        return (await products({ column: "slug", value: slug }))[0] ?? null;
      },
      async saveProduct(product, a) {
        const t = stateToRows({ ...emptyState(), products: [product] });
        await rpc("save_product", { p: t.products[0], variants: t.variants, media: t.product_media, audit: auditRow(a) });
      },
      async saveCategory(category, a) {
        const t = stateToRows({ ...emptyState(), categories: [category] });
        await rpc("save_category", { c: t.categories[0], audit: auditRow(a) });
      },
    },
    contacts: {
      listContacts: () => contacts(),
      async getContact(id) {
        return (await contacts({ id }))[0] ?? null;
      },
      async listConsent() {
        const [consent_events, suppressions] = await Promise.all([rows("consent_events"), rows("suppressions")]);
        const st = rowsToState({ ...emptyTables(), consent_events, suppressions });
        return { consentEvents: st.consentEvents, suppressions: st.suppressions };
      },
      async updateContact(contact, a) {
        const r = contactRowsOf([contact]);
        await rpc("save_contacts", { contacts: r.contacts, tags: r.tags, audit: auditRow(a) });
      },
      async insertContacts(list, a) {
        const r = contactRowsOf(list);
        await rpc("save_contacts", { contacts: r.contacts, tags: r.tags, audit: auditRow(a) });
      },
    },
  };
}
