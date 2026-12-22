import { describe, expect, it } from "vitest";
import { menuItemListJsonLd, policiesFaqJsonLd, productDescription } from "@/lib/seo";

describe("SEO fixes", () => {
  const parts = { from: (p: string) => `from ${p}`, notice: (d: number) => `${d} days' notice`, formatPrice: (c: number) => `$${(c / 100).toFixed(2)}`, place: "Calgary" };
  it("product snippets come from the product's own data and stay within 155 characters", () => {
    const d = productDescription({ summary: "Deep cocoa layers and a glossy ganache drip.", pricing: "fixed", variants: [{ priceCents: 9500 }, { priceCents: 12000 }], leadTimeDays: 3 }, parts);
    expect(d).toBe("Deep cocoa layers and a glossy ganache drip · from $95.00 · 3 days' notice · Calgary");
    const long = productDescription({ summary: "x".repeat(150), pricing: "quote", variants: [], leadTimeDays: null }, parts);
    expect(long.length).toBeLessThanOrEqual(155);
  });
  it("menu list and FAQ data only from real items; empty policies give no FAQ", () => {
    const list = menuItemListJsonLd("en", [{ name: "Cake", slug: "cake", image: "/media/a" }]) as { itemListElement: { url: string; position: number }[] };
    expect(list.itemListElement[0]).toMatchObject({ position: 1 });
    expect(list.itemListElement[0].url).toMatch(/\/en\/menu\/cake$/);
    expect(policiesFaqJsonLd([{ title: "", body: "" }])).toBeNull();
    expect(policiesFaqJsonLd([{ title: "Deposit?", body: "50% to confirm." }])).toMatchObject({ "@type": "FAQPage", mainEntity: [{ name: "Deposit?", acceptedAnswer: { text: "50% to confirm." } }] });
  });
});
