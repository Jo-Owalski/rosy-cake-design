import "server-only";
import { env } from "@/lib/config/env";
import { getStore } from "@/lib/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { createMockRepos } from "./mock";
import { createSupabaseRepos } from "./supabase";
import type { Repos } from "./types";

const g = globalThis as unknown as { __rosyRepos?: Repos };

/** Repositories for the current mode: Supabase when APP_MODE=live, the demo JSON store otherwise. */
export function getRepos(): Repos {
  if (env().APP_MODE === "live") return createSupabaseRepos(createAdminClient());
  g.__rosyRepos ??= createMockRepos(getStore());
  return g.__rosyRepos;
}

export type { Repos, CatalogueRepo, AuditEntry } from "./types";
export type { Scope } from "./unit-of-work";

/** For pages: opts the route into per-request rendering (like readState) before reading data. */
export async function pageRepos(): Promise<Repos> {
  const { connection } = await import("next/server");
  await connection();
  return getRepos();
}

/**
 * Data for one multi-table operation (orders, payments, documents, reminders…): only the rows
 * the scope names are loaded in live mode, and tx() commits atomically. In demo mode it is the
 * JSON store itself.
 */
export function storeFor(scope: import("./unit-of-work").Scope) {
  return getRepos().unitOfWork(scope);
}

/** storeFor() for pages: opts the route into per-request rendering first. */
export async function pageStoreFor(scope: import("./unit-of-work").Scope) {
  const { connection } = await import("next/server");
  await connection();
  return storeFor(scope);
}

/** Scope fields to find an existing customer by the numbers and email they typed. */
export async function contactLookup(input: { phone?: string | null; whatsapp?: string | null; email?: string | null }) {
  const { normalizePhone, normalizeEmail } = await import("@/lib/domain/phone");
  const numbers = [input.phone, input.whatsapp].map((n) => (n ? normalizePhone(n) : null)).filter((n): n is string => Boolean(n));
  const email = input.email ? normalizeEmail(input.email) : null;
  return { contactNumbers: numbers, contactEmails: email ? [email] : [] };
}

/** Everything placing a new order or request may read: catalogue, the date's bookings, the customer, the promotion. */
export async function newOrderScope(input: { requestedDate: string; phone?: string | null; whatsapp?: string | null; email?: string | null; promoCode?: string | null }) {
  return {
    catalogue: true,
    dates: [input.requestedDate],
    promoCodes: input.promoCode ? [input.promoCode.trim()] : [],
    ...(await contactLookup(input)),
  };
}
