import { describe, expect, it } from "vitest";
import { createMockRepos } from "@/lib/db/repos/mock";
import type { Repos } from "@/lib/db/repos/types";
import { commitContactImport, contactsToCsv, listContacts, setContactNumbers, setContactTags } from "@/lib/services/contacts";
import { freshStore } from "./helpers";

/** Contract for any contacts repository (demo store now; Supabase with RUN_SUPABASE_TESTS=1 once applied). */
function contactsContract(name: string, make: () => Promise<Repos>) {
  describe(`contacts repository contract: ${name}`, () => {
    it("edits numbers and tags; refuses another contact's WhatsApp number", async () => {
      const { contacts } = await make();
      await setContactNumbers(contacts, "con_ava", { phone: "(403) 555-0199", whatsapp: "(587) 555-0177" }, "owner");
      await setContactTags(contacts, "con_ava", ["vip", "wedding"], "owner");
      expect(await contacts.getContact("con_ava")).toMatchObject({ phoneE164: "+14035550199", whatsappE164: "+15875550177", tags: ["vip", "wedding"] });
      await expect(setContactNumbers(contacts, "con_noah", { phone: "403 555 0102", whatsapp: "587 555 0177" }, "owner")).rejects.toThrow("Another contact already uses this WhatsApp number.");
      await expect(setContactTags(contacts, "con_nobody", [], "owner")).rejects.toThrow("Contact not found");
    });

    it("imports only new rows, never consent, and lists them", async () => {
      const { contacts } = await make();
      const n = await commitContactImport(contacts, "name,phone,email\nAva again,403-555-0101,\nNew Person,(403) 262-1234,new@example.com\n", ["fair"], "owner");
      expect(n).toBe(1);
      const all = await contacts.listContacts();
      expect(all.find((c) => c.name === "New Person")).toMatchObject({ phoneE164: "+14032621234", whatsappE164: "+14032621234", tags: ["fair"] });
      const consent = await contacts.listConsent();
      expect(consent.consentEvents.some((e) => all.find((c) => c.name === "New Person")!.id === e.contactId)).toBe(false);
      expect(contactsToCsv({ contacts: all })).toContain("New Person,'+14032621234,'+14032621234,new@example.com,fair,en"); // + neutralised for spreadsheets
      const list = listContacts({ contacts: all, ...consent, orders: [], conversations: [] }, { tag: "fair" });
      expect(list.rows.map((r) => r.contact.name)).toEqual(["New Person"]);
    });
  });
}

contactsContract("demo store", async () => createMockRepos(freshStore()));
