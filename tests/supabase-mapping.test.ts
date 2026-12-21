import { describe, expect, it } from "vitest";
import { rowsToState, stateToRows, TABLES } from "@/lib/db/supabase/mapping";
import type { DbState } from "@/lib/db/types";
import { addWhatsappNumbers } from "@/lib/db/store";
import { createStandardOrder } from "@/lib/services/orders";
import { freshStore, openDate, baseOrder, NOW } from "./helpers";

/** Same shape the database gives back: optional fields filled with their stored defaults. */
function normalise(st: DbState): DbState {
  const c = JSON.parse(JSON.stringify(addWhatsappNumbers(structuredClone(st)))) as DbState;
  for (const o of c.orders) o.locale ??= "en";
  for (const ct of c.contacts) ct.preferredLocale ??= "en";
  c.categories.sort((a, b) => a.position - b.position);
  // Postgres stores instants in UTC: "2027-04-01T23:59:59-07:00" comes back as "…06:59:59.000Z" (same instant).
  for (const p of c.promotions) for (const k of ["startsAt", "endsAt"] as const) if (p[k]) p[k] = new Date(p[k]!).toISOString();
  return c;
}

describe("Supabase row mapping (no database needed)", () => {
  it("round-trips the demo state: rowsToState(stateToRows(s)) equals s", async () => {
    const store = freshStore();
    await createStandardOrder(store, { ...baseOrder(openDate(5)), phone: "403 262 1234", locale: "fr" }, NOW);
    const st = store.read((s) => s);
    const rows = stateToRows(st);
    expect(Object.keys(rows).sort()).toEqual([...TABLES].sort());
    const back = rowsToState(JSON.parse(JSON.stringify(rows)));
    expect(normalise(back)).toEqual(normalise(st));
  });

  it("puts nested data in child tables and keeps line order", async () => {
    const st = freshStore().read((s) => s);
    const rows = stateToRows(st);
    expect(rows.variants.length).toBe(st.products.reduce((n, p) => n + p.variants.length, 0));
    expect(rows.contact_tags.length).toBe(st.contacts.reduce((n, c) => n + c.tags.length, 0));
    expect(rows.whatsapp_templates.length).toBe((st.whatsappTemplates ?? []).length * 2);
    expect(rows.business_settings).toEqual([{ id: 1, data: st.settings }]);
  });
});
