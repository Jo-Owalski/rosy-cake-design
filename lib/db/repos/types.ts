import type { Category, Contact, DbState, Product } from "@/lib/db/types";
import type { DataStore } from "@/lib/db/store";
import type { Scope } from "./unit-of-work";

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

export interface ContactsRepo {
  listContacts(): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | null>;
  /** Marketing consent history and suppressions (read-only here: consent changes only through recorded events). */
  listConsent(): Promise<Pick<DbState, "consentEvents" | "suppressions">>;
  /** Updates a contact (numbers, tags) with its audit entry, atomically. Unique numbers are enforced by the store. */
  updateContact(contact: Contact, audit: AuditEntry): Promise<void>;
  /** Inserts imported contacts and one audit entry, all or nothing. */
  insertContacts(contacts: Contact[], audit: AuditEntry): Promise<void>;
}

export interface Repos {
  catalogue: CatalogueRepo;
  contacts: ContactsRepo;
  /**
   * For operations spanning several tables (orders, payments, documents, reminders…): the rows of
   * the scope, then one atomic commit. The demo store ignores the scope (it holds everything).
   */
  unitOfWork(scope: Scope): Promise<DataStore>;
}
