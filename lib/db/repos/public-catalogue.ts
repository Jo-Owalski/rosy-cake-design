import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getRepos } from "./index";

/** Tag of the cached public catalogue; admin catalogue saves call updateTag(CATALOGUE_TAG). */
export const CATALOGUE_TAG = "catalogue";

/**
 * Categories and products for the storefront, cached across requests (Cache Components) and
 * refreshed the moment the owner saves anything in the catalogue. Display only: checkout, the
 * cart and every order re-read prices and availability from the database, never from here.
 */
async function cachedCatalogue() {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  cacheLife("hours");
  const c = getRepos().catalogue;
  const [products, categories] = await Promise.all([c.listProducts(), c.listCategories()]);
  return { products, categories };
}

export const publicCatalogue = {
  listProducts: async () => (await cachedCatalogue()).products,
  listCategories: async () => (await cachedCatalogue()).categories,
  getProductBySlug: async (slug: string) => (await cachedCatalogue()).products.find((p) => p.slug === slug) ?? null,
};
