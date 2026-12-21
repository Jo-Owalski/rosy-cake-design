import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { readState } from "@/lib/data";
import { pageStoreFor, type Scope } from "@/lib/db/repos";
import { DomainError } from "@/lib/services/common";
import type { DbState } from "@/lib/db/types";
import { withLocale } from "@/lib/i18n/config";
import { requestLocale } from "@/lib/i18n/server";
import { translateAdmin } from "@/lib/i18n/admin-messages";

const withParam = (url: string, k: string, v: string) => `${url}${url.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(v)}`;

/**
 * Every admin mutation goes through here: re-check authorization, run, map expected
 * errors to a flash message (shown as a toast), revalidate, redirect back.
 */
export async function runAdmin(back: string, fn: (actor: string) => Promise<unknown>, okMsg: string | ((r: unknown) => string)): Promise<never> {
  const actor = await requireAdmin();
  const locale = await requestLocale();
  back = withLocale(locale, back);
  let result: unknown;
  try {
    result = await fn(actor);
  } catch (e) {
    if (e instanceof DomainError || e instanceof z.ZodError || (e instanceof Error && /amount|Enter|Credential/.test(e.message))) {
      // Our own sentences ("Enter a valid phone number.") stand alone; zod's defaults get the field name.
      const issue = e instanceof z.ZodError ? e.issues[0] : null;
      const msg = issue ? (/^[A-Z]/.test(issue.message) ? issue.message : `${issue.path.join(".")}: ${issue.message}`) : (e as Error).message;
      redirect(withParam(back, "error", translateAdmin(msg, locale)));
    }
    throw e;
  }
  revalidatePath("/[lang]/admin", "layout");
  redirect(withParam(back, "msg", translateAdmin(typeof okMsg === "function" ? okMsg(result) : okMsg, locale)));
}

/** Every admin page reads through here so authorization is checked per page, not only in the layout. */
export async function readAdmin<T>(fn: (s: Readonly<DbState>) => T): Promise<T> {
  await requireAdmin();
  return readState(fn);
}

/** Like readAdmin, but reads only the rows the page needs (see lib/db/repos/unit-of-work.ts). */
export async function readAdminScope<T>(scope: Scope, fn: (s: Readonly<DbState>) => T): Promise<T> {
  await requireAdmin();
  return (await pageStoreFor(scope)).read(fn);
}
