import { describe, expect, it } from "vitest";
import { createMockRepos } from "@/lib/db/repos/mock";
import type { Repos } from "@/lib/db/repos/types";
import { addProductImage, removeProductImage, saveCategory, saveProduct, type ProductInput } from "@/lib/services/catalogue";
import { freshStore } from "./helpers";

const input = (over: Partial<ProductInput> = {}): ProductInput => ({
  name: "Lemon Drizzle", summary: "Bright and zesty", description: "", category: "cakes",
  variants: [{ label: '6" round', servings: "8", priceCents: 6500 }, { label: '8" round', servings: "14", priceCents: 9000 }],
  flavours: ["Lemon"], allowsInscription: true, leadTimeDays: null, depositBps: null, capacityUnits: 1, published: true, featured: false, allergenNote: "",
  ...over,
});

/**
 * Contract for any catalogue repository: the same expectations must hold for the demo store and
 * for Supabase (run against a hosted test schema with RUN_SUPABASE_TESTS=1 once migrations exist).
 */
function catalogueContract(name: string, make: () => Promise<Repos>) {
  describe(`catalogue repository contract: ${name}`, () => {
    it("creates a product with a unique slug, keeps size ids by label on update", async () => {
      const { catalogue } = await make();
      const id = await saveProduct(catalogue, null, input(), "owner");
      const twin = await saveProduct(catalogue, null, input(), "owner");
      const [a, b] = await Promise.all([catalogue.getProduct(id), catalogue.getProduct(twin)]);
      expect(a!.slug).toBe("lemon-drizzle");
      expect(b!.slug).not.toBe(a!.slug);
      await saveProduct(catalogue, id, input({ variants: [{ label: '8" round', servings: "14", priceCents: 9500 }] }), "owner");
      const after = await catalogue.getProductBySlug("lemon-drizzle");
      expect(after!.variants).toEqual([{ id: a!.variants[1].id, label: '8" round', servings: "14", priceCents: 9500 }]);
    });

    it("quote-only categories drop sizes; fixed ones require one", async () => {
      const { catalogue } = await make();
      const id = await saveProduct(catalogue, null, input({ category: "custom" }), "owner");
      expect((await catalogue.getProduct(id))!.pricing).toBe("quote");
      expect((await catalogue.getProduct(id))!.variants).toEqual([]);
      await expect(saveProduct(catalogue, null, input({ variants: [] }), "owner")).rejects.toThrow("Add at least one size with a price.");
      await expect(saveProduct(catalogue, null, input({ category: "nope" }), "owner")).rejects.toThrow("Choose a category.");
    });

    it("adds photos (max 8) and removes them", async () => {
      const { catalogue } = await make();
      const id = await saveProduct(catalogue, null, input(), "owner");
      for (let i = 0; i < 8; i++) await addProductImage(catalogue, id, { id: `img_${i}`, src: `/media/img_${i}`, alt: "Cake", width: 1200, height: 1500 }, "owner");
      await expect(addProductImage(catalogue, id, { id: "img_9", src: "/media/img_9", alt: "Cake", width: 1, height: 1 }, "owner")).rejects.toThrow("Up to 8 photos");
      await removeProductImage(catalogue, id, "img_3", "owner");
      expect((await catalogue.getProduct(id))!.images.map((i) => i.id)).toEqual(["img_0", "img_1", "img_2", "img_4", "img_5", "img_6", "img_7"]);
    });

    it("categories: unique names, and no change of how a category is sold while it has products", async () => {
      const { catalogue } = await make();
      await expect(saveCategory(catalogue, null, { name: "Cupcakes", description: "", service: "standard", position: 9, published: true }, "owner")).rejects.toThrow("already exists");
      const cakes = (await catalogue.listCategories()).find((c) => c.slug === "cakes")!;
      await expect(saveCategory(catalogue, cakes.id, { ...cakes, service: "custom" }, "owner")).rejects.toThrow("Move this category's products");
      const id = await saveCategory(catalogue, null, { name: "Tartes", description: "Fruit tarts", service: "standard", position: 9, published: true, fr: { name: "Tartes" } }, "owner");
      const list = await catalogue.listCategories();
      expect(list.at(-1)).toMatchObject({ id, slug: "tartes", fr: { name: "Tartes" } });
      expect(list.map((c) => c.position)).toEqual([...list.map((c) => c.position)].sort((x, y) => x - y));
    });
  });
}

catalogueContract("demo store", async () => createMockRepos(freshStore()));

describe("demo catalogue repository specifics", () => {
  it("records an audit entry with each save", async () => {
    const store = freshStore();
    const repos = createMockRepos(store);
    const id = await saveProduct(repos.catalogue, null, input(), "owner");
    expect(store.read((s) => s.audit.at(-1))).toMatchObject({ actor: "owner", action: "product.create", target: id });
  });
});
