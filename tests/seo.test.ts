import { afterEach, describe, expect, it } from "vitest";
import { bakeryJsonLd, pageAlternates, productJsonLd, siteUrl } from "@/lib/seo";
import { freshStore } from "./helpers";

const prev = process.env.APP_URL;
afterEach(() => { process.env.APP_URL = prev; });

describe("SEO metadata", () => {
  it("canonical and hreflang point to both languages and x-default", () => {
    expect(pageAlternates("fr", "/menu")).toEqual({ canonical: "/fr/menu", languages: { "en-CA": "/en/menu", "fr-CA": "/fr/menu", "x-default": "/en/menu" } });
  });
  it("production links use APP_URL (rosycake.com)", () => {
    process.env.APP_URL = "https://rosycake.com/";
    expect(siteUrl()).toBe("https://rosycake.com");
    const s = freshStore().read((x) => x.settings);
    expect(bakeryJsonLd("en", s, "d").url).toBe("https://rosycake.com/en");
  });
  it("structured data only uses facts from Settings: empty fields are left out", () => {
    const s = { ...freshStore().read((x) => x.settings), contactPhone: "", address: "", openingHours: [], googleReviewUrl: "", social: {} };
    const ld = bakeryJsonLd("fr", s, "d") as Record<string, unknown>;
    expect(ld.telephone).toBeUndefined();
    expect(ld.openingHours).toBeUndefined();
    expect(ld.sameAs).toBeUndefined();
    expect((ld.address as Record<string, unknown>).streetAddress).toBeUndefined();
    expect(JSON.stringify(ld)).not.toMatch(/rating|review|priceRange/i);
  });
  it("products are made to order, priced in CAD from their sizes", () => {
    const p = freshStore().read((x) => x.products.find((y) => y.pricing === "fixed")!);
    const ld = productJsonLd("en", p, "Rosy Cake Design") as { offers: Record<string, unknown> };
    expect(ld.offers.availability).toBe("https://schema.org/MadeToOrder");
    expect(ld.offers.priceCurrency).toBe("CAD");
  });
});
