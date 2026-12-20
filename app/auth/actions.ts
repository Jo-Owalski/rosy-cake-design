"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { endDemoSession, startDemoSession, supabaseAuthEnabled } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

/** Demo-only login (no Supabase configured, APP_MODE=mock). */
export async function demoLogin(_prev: string | undefined, form: FormData): Promise<string | undefined> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`login:${ip}`, 5, 60_000)) return "Too many attempts. Please wait a minute.";
  const ok = await startDemoSession(String(form.get("password") ?? ""));
  if (!ok) return "Incorrect password.";
  redirect("/admin");
}

/** Ends either kind of session server-side. */
export async function logout() {
  if (supabaseAuthEnabled()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  await endDemoSession();
  redirect("/auth/login");
}
