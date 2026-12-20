import { describe, expect, it } from "vitest";
import { listContacts } from "@/lib/services/contacts";
import { freshStore, NOW } from "./helpers";

async function store40() {
  const store = freshStore();
  await store.tx((s) => {
    for (let i = 0; i < 40; i++)
      s.contacts.push({ id: `con_t${String(i).padStart(2, "0")}`, name: `Test ${String(i).padStart(2, "0")}`, phoneE164: `+1403555${String(1000 + i)}`, whatsappE164: `+1403555${String(1000 + i)}`, email: `t${i}@example.com`, tags: i % 2 ? ["fair"] : [], createdAt: new Date(NOW.getTime() + i * 1000).toISOString(), preferredLocale: i % 4 === 0 ? "fr" : "en" });
    s.consentEvents.push({ contactId: "con_t01", channel: "email", status: "granted", source: "website order form", evidence: "x", at: NOW.toISOString() });
    s.consentEvents.push({ contactId: "con_t02", channel: "whatsapp", status: "granted", source: "import", evidence: "x", at: NOW.toISOString() });
    s.suppressions.push({ contactId: "con_t02", channel: "whatsapp", at: NOW.toISOString() }); // STOP wins over the grant
  });
  return store;
}

describe("listContacts (contacts table)", () => {
  it("pages by 20 with totals, clamps the page, newest first by default", async () => {
    const s = (await store40()).read((x) => x);
    const p1 = listContacts(s);
    expect([p1.total, p1.pages, p1.rows.length, p1.page]).toEqual([43, 3, 20, 1]);
    expect(p1.rows[0].contact.id).toBe("con_t39");
    expect(listContacts(s, { page: 3 }).rows.length).toBe(3);
    expect(listContacts(s, { page: 99 }).page).toBe(3);
  });

  it("searches name, email, tags and numbers (digits only)", async () => {
    const s = (await store40()).read((x) => x);
    expect(listContacts(s, { q: "test 07" }).rows.map((r) => r.contact.id)).toEqual(["con_t07"]);
    expect(listContacts(s, { q: "t12@example" }).total).toBe(1);
    expect(listContacts(s, { q: "(403) 555-1015" }).rows[0].contact.id).toBe("con_t15");
  });

  it("filters by tag, language and consent; STOP counts as no consent", async () => {
    const s = (await store40()).read((x) => x);
    expect(listContacts(s, { tag: "fair" }).total).toBe(20);
    expect(listContacts(s, { lang: "fr" }).rows.every((r) => r.contact.preferredLocale === "fr")).toBe(true);
    const email = listContacts(s, { email: "yes" });
    expect(email.rows.map((r) => r.contact.id)).toContain("con_t01");
    expect(email.rows.find((r) => r.contact.id === "con_t01")!.email).toMatchObject({ granted: true, source: "website order form" });
    expect(listContacts(s, { whatsapp: "yes" }).rows.map((r) => r.contact.id)).not.toContain("con_t02");
    expect(listContacts(s, { tag: "nope", lang: "zz", email: "maybe" }).total).toBe(0);
  });

  it("sorts by name and orders, ignores unknown sorts", async () => {
    const s = (await store40()).read((x) => x);
    const names = listContacts(s, { sort: "name", pageSize: 100 }).rows.map((r) => r.contact.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "fr")));
    expect(listContacts(s, { sort: "-orders" }).rows[0].orders).toBeGreaterThanOrEqual(1);
    expect(listContacts(s, { sort: "drop table" }).sort).toBe("-created");
  });
});
