import type { Category, Product, ProductImage, Variant } from "@/lib/db/types";
import type { CatalogueRepo } from "@/lib/db/repos/types";
import { DomainError, newId } from "./common";

/** Catalogue rules (owner side). Storage goes through the catalogue repository (mock or Supabase). */

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export type ProductInput = {
  name: string;
  summary: string;
  description: string;
  category: string;
  /** Sizes as entered; ids are kept for sizes whose label did not change. */
  variants: Omit<Variant, "id">[];
  flavours: string[];
  allowsInscription: boolean;
  leadTimeDays: number | null;
  depositBps: number | null;
  capacityUnits: number;
  published: boolean;
  featured: boolean;
  allergenNote: string;
  fr?: Product["fr"];
};

export async function saveProduct(repo: CatalogueRepo, productId: string | null, input: ProductInput, actor: string) {
  const categories = await repo.listCategories();
  const cat = categories.find((c) => c.slug === input.category);
  if (!cat) throw new DomainError("Choose a category.");
  const existing = productId ? await repo.getProduct(productId) : null;
  if (productId && !existing) throw new DomainError("Product not found");
  const pricing = cat.service === "standard" ? "fixed" : "quote";
  const variants: Variant[] =
    pricing === "fixed" ? input.variants.map((v) => ({ ...v, id: existing?.variants.find((x) => x.label === v.label)?.id ?? newId("var") })) : [];
  if (pricing === "fixed" && variants.length === 0) throw new DomainError("Add at least one size with a price.");
  const fields = { ...input, category: cat.slug, pricing, variants } as const;
  if (existing) {
    await repo.saveProduct({ ...existing, ...fields, variants: [...variants], flavours: [...input.flavours] }, { actor, action: "product.update", target: existing.id, meta: { published: input.published } });
    return existing.id;
  }
  const taken = new Set((await repo.listProducts()).map((p) => p.slug));
  let slug = slugify(input.name) || newId("p");
  while (taken.has(slug)) slug = `${slugify(input.name) || "p"}-${Math.floor(Math.random() * 1000)}`;
  const product: Product = { id: newId("prd"), slug, placeholderTone: "rose", images: [], ...fields, variants: [...variants], flavours: [...input.flavours] };
  await repo.saveProduct(product, { actor, action: "product.create", target: product.id });
  return product.id;
}

export async function addProductImage(repo: CatalogueRepo, productId: string, image: ProductImage, actor: string) {
  const p = await repo.getProduct(productId);
  if (!p) throw new DomainError("Product not found");
  if (p.images.length >= 8) throw new DomainError("Up to 8 photos per product.");
  await repo.saveProduct({ ...p, images: [...p.images, image] }, { actor, action: "product.image.add", target: p.id });
}

/** The file stays in storage: issued material may reference it. */
export async function removeProductImage(repo: CatalogueRepo, productId: string, imageId: string, actor: string) {
  const p = await repo.getProduct(productId);
  if (!p) throw new DomainError("Product not found");
  await repo.saveProduct({ ...p, images: p.images.filter((i) => i.id !== imageId) }, { actor, action: "product.image.remove", target: p.id });
}

export type CategoryInput = Pick<Category, "name" | "description" | "service" | "position" | "published" | "fr">;

export async function saveCategory(repo: CatalogueRepo, categoryId: string | null, input: CategoryInput, actor: string) {
  const categories = await repo.listCategories();
  const existing = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
  if (categoryId && !existing) throw new DomainError("Category not found");
  if (existing) {
    if (existing.service !== input.service && (await repo.listProducts()).some((p) => p.category === existing.slug))
      throw new DomainError("Move this category's products before changing how it is sold.");
    await repo.saveCategory({ ...existing, ...input }, { actor, action: "category.update", target: existing.id });
    return existing.id;
  }
  const slug = slugify(input.name);
  if (!slug || categories.some((c) => c.slug === slug)) throw new DomainError("A category with that name already exists.");
  const category: Category = { id: newId("cat"), slug, ...input };
  await repo.saveCategory(category, { actor, action: "category.create", target: slug });
  return category.id;
}
