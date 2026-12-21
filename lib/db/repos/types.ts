import type { Category, Product } from "@/lib/db/types";

/**
 * Data-access layer (method B, docs/SUPABASE-ADAPTER-PLAN.md). Each business area has a
 * repository with two implementations: mock (the demo JSON store) and Supabase (targeted queries
 * and all-or-nothing SQL functions). Services hold the business rules and call these.
 */

export type AuditEntry = { actor: string; action: string; target: string; meta?: Record<string, string | number | boolean | null> };

export interface CatalogueRepo {
  /** Categories ordered by position. */
  listCategories(): Promise<Category[]>;
  listProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product | null>;
  getProductBySlug(slug: string): Promise<Product | null>;
  /** Creates or replaces the product with its sizes and photos, and records the audit entry, atomically. */
  saveProduct(product: Product, audit: AuditEntry): Promise<void>;
  saveCategory(category: Category, audit: AuditEntry): Promise<void>;
}

export interface Repos {
  catalogue: CatalogueRepo;
}
