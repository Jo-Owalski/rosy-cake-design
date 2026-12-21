import type { Store } from "@/lib/db/store";
import { audit } from "@/lib/services/common";
import type { Repos } from "./types";

/** Demo implementation over the JSON store. Each write is one serialised transaction, like the SQL functions. */
export function createMockRepos(store: Store): Repos {
  return {
    catalogue: {
      async listCategories() {
        return store.read((s) => [...s.categories].sort((a, b) => a.position - b.position));
      },
      async listProducts() {
        return store.read((s) => s.products);
      },
      async getProduct(id) {
        return store.read((s) => s.products.find((p) => p.id === id) ?? null);
      },
      async getProductBySlug(slug) {
        return store.read((s) => s.products.find((p) => p.slug === slug) ?? null);
      },
      async saveProduct(product, a) {
        await store.tx((s) => {
          const i = s.products.findIndex((p) => p.id === product.id);
          if (i >= 0) s.products[i] = structuredClone(product);
          else s.products.push(structuredClone(product));
          audit(s, a.actor, a.action, a.target, a.meta);
        });
      },
      async saveCategory(category, a) {
        await store.tx((s) => {
          const i = s.categories.findIndex((c) => c.id === category.id);
          const old = i >= 0 ? s.categories[i] : null;
          if (old && old.slug !== category.slug) for (const p of s.products) if (p.category === old.slug) p.category = category.slug;
          if (i >= 0) s.categories[i] = structuredClone(category);
          else s.categories.push(structuredClone(category));
          audit(s, a.actor, a.action, a.target, a.meta);
        });
      },
    },
  };
}
