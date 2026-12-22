import { describe, expect, it } from "vitest";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";
import { fmt } from "@/lib/i18n/format";

describe("notice wording", () => {
  it("says how many days ahead to order, with a singular form", () => {
    expect(fmt(fr.menu.notice, { days: 3 })).toBe("Commander 3 jours à l'avance");
    expect(fr.menu.noticeOne).toBe("Commander 1 jour à l'avance");
    expect(fmt(en.menu.notice, { days: 3 })).toBe("Order 3 days ahead");
    expect(en.menu.noticeOne).toBe("Order 1 day ahead");
  });
});
