import { describe, expect, it } from "vitest";
import { deleteRecipe, lines, publishedRecipes, recipePage, recipeSlug, saveRecipe } from "@/lib/services/recipes";
import { recipeJsonLd } from "@/lib/seo";
import { freshStore, NOW } from "./helpers";

const base = { title: "Gâteau au chocolat", ingredients: "- 200 g de chocolat\n• 3 œufs\n\n1. 100 g de sucre", steps: "Faire fondre\nMélanger\nCuire", publish: "published" as const };

describe("recipes & ideas", () => {
  it("slugs drop accents; ingredient and step lists drop markers and blanks", () => {
    expect(recipeSlug("Gâteau à l'œuf crème brûlée!")).toBe("gateau-a-l-oeuf-creme-brulee");
    expect(lines(base.ingredients)).toEqual(["200 g de chocolat", "3 œufs", "100 g de sucre"]);
  });

  it("French and English are separate posts, optionally linked both ways", async () => {
    const store = freshStore();
    const fr = await store.tx((s) => saveRecipe(s, null, { ...base, locale: "fr" }, "owner", NOW));
    const en = await store.tx((s) => saveRecipe(s, null, { ...base, locale: "en", title: "Chocolate cake", translationOf: fr.id }, "owner", NOW));
    store.read((s) => {
      expect(s.recipes!.find((r) => r.id === fr.id)!.translationOf).toBe(en.id);
      expect(publishedRecipes(s, "fr").map((r) => r.title)).toEqual(["Gâteau au chocolat"]);
      expect(publishedRecipes(s, "en").map((r) => r.title)).toEqual(["Chocolate cake"]);
      expect(recipePage(s, "en", "chocolate-cake")!.other!.slug).toBe("gateau-au-chocolat");
      expect(recipePage(s, "fr", "chocolate-cake")).toBeNull(); // English slug is not a French page
    });
    await expect(store.tx((s) => saveRecipe(s, fr.id, { ...base, locale: "en" }, "owner"))).rejects.toThrow(/keeps its language/);
    await expect(store.tx((s) => saveRecipe(s, null, { ...base, locale: "fr" }, "owner"))).rejects.toThrow(/web address/);
    await expect(store.tx((s) => saveRecipe(s, null, { ...base, locale: "fr", title: "Autre", translationOf: fr.id }, "owner"))).rejects.toThrow(/other language/);
    await store.tx((s) => deleteRecipe(s, fr.id, "owner"));
    store.read((s) => { expect(s.recipes!.find((r) => r.id === en.id)!.translationOf).toBeNull(); });
  });

  it("drafts stay hidden; publishing needs ingredients and steps; videos only from her networks", async () => {
    const store = freshStore();
    await store.tx((s) => saveRecipe(s, null, { locale: "en", title: "Idea", publish: "draft" }, "owner"));
    store.read((s) => { expect(publishedRecipes(s, "en")).toEqual([]); });
    await expect(store.tx((s) => saveRecipe(s, null, { locale: "en", title: "Empty", publish: "published" }, "owner"))).rejects.toThrow(/ingredient/);
    await expect(store.tx((s) => saveRecipe(s, null, { ...base, locale: "en", title: "V", videoUrl: "https://evil.test/x" }, "owner"))).rejects.toThrow(/YouTube/);
  });

  it("Recipe structured data comes from the recipe only", async () => {
    const store = freshStore();
    const r = await store.tx((s) => saveRecipe(s, null, { ...base, locale: "fr", prepMinutes: "20", cookMinutes: "35", servings: "8" }, "owner", NOW));
    const ld = recipeJsonLd(r, "Rosy Cake Design", "https://www.rosycake.com/fr/recipes/gateau-au-chocolat") as Record<string, unknown>;
    expect(ld).toMatchObject({ "@type": "Recipe", name: "Gâteau au chocolat", prepTime: "PT20M", cookTime: "PT35M", totalTime: "PT55M", recipeYield: "8", inLanguage: "fr-CA" });
    expect((ld.recipeInstructions as unknown[]).length).toBe(3);
    expect(JSON.stringify(ld)).not.toMatch(/rating|review/i);
  });
});
