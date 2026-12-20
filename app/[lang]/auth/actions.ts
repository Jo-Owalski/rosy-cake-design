"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { endDemoSession, startDemoSession, supabaseAuthEnabled } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { withLocale } from "@/lib/i18n/config";
import { requestLocale, translateError } from "@/lib/i18n/server";

/** Demo-only login (no Supabase configured, APP_MODE=mock). */
export async function demoLogin(_prev: string | undefined, form: FormData): Promise<string | undefined> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const locale = await requestLocale();
  if (!rateLimit(`login:${ip}`, 5, 60_000)) return translateError("Too many attempts. Please wait a minute.", locale);
  const ok = await startDemoSession(String(form.get("password") ?? ""));
  if (!ok) return translateError("Incorrect password.", locale);
  redirect(withLocale(locale, "/admin"));
}

/** Ends either kind of session server-side. */
export async function logout() {
  if (supabaseAuthEnabled()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  await endDemoSession();
  redirect(withLocale(await requestLocale(), "/auth/login"));
}
