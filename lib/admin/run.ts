import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { readState } from "@/lib/data";
import { DomainError } from "@/lib/services/common";
import type { DbState } from "@/lib/db/types";

const withParam = (url: string, k: string, v: string) => `${url}${url.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(v)}`;

/**
 * Every admin mutation goes through here: re-check authorization, run, map expected
 * errors to a flash message (shown as a toast), revalidate, redirect back.
 */
export async function runAdmin(back: string, fn: (actor: string) => Promise<unknown>, okMsg: string | ((r: unknown) => string)): Promise<never> {
  const actor = await requireAdmin();
  let result: unknown;
  try {
    result = await fn(actor);
  } catch (e) {
    if (e instanceof DomainError || e instanceof z.ZodError || (e instanceof Error && /amount|Enter|Credential/.test(e.message))) {
      const msg = e instanceof z.ZodError ? `${e.issues[0].path.join(".")}: ${e.issues[0].message}` : e.message;
      redirect(withParam(back, "error", msg));
    }
    throw e;
  }
  revalidatePath("/admin", "layout");
  redirect(withParam(back, "msg", typeof okMsg === "function" ? okMsg(result) : okMsg));
}

/** Every admin page reads through here so authorization is checked per page, not only in the layout. */
export async function readAdmin<T>(fn: (s: Readonly<DbState>) => T): Promise<T> {
  await requireAdmin();
  return readState(fn);
}
