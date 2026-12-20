import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { env } from "@/lib/config/env";
import { hmacHex, safeEqual } from "@/lib/domain/tokens";
import { hasEnvVars } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";

/**
 * Owner authorization.
 * - Supabase configured (starter's hasEnvVars): Supabase Auth session (cookie-based,
 *   refreshed by proxy.ts) AND membership in admin_profiles via the is_admin() RPC.
 * - Supabase not configured (mock demo only): signed http-only cookie unlocked by
 *   ADMIN_DEMO_PASSWORD. Refused when APP_MODE=live.
 */
const DEMO_COOKIE = "rcd_demo_admin";
const DEMO_TTL_MS = 12 * 60 * 60 * 1000;

export type AdminIdentity = { id: string; email: string | null; method: "supabase" | "demo" };

export function supabaseAuthEnabled() {
  return Boolean(hasEnvVars);
}

export function verifyDemoCookie(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [expStr, mac] = value.split(".");
  const exp = Number(expStr);
  if (!exp || exp < now || !mac) return false;
  return safeEqual(mac, hmacHex(env().SESSION_SECRET, `admin:${exp}`));
}

export function signDemoCookie(exp: number) {
  return `${exp}.${hmacHex(env().SESSION_SECRET, `admin:${exp}`)}`;
}

export async function getAdmin(): Promise<AdminIdentity | null> {
  await connection(); // request-time only: reads cookies and the clock
  if (supabaseAuthEnabled()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (!claims?.sub) return null;
    const { data: isAdmin, error } = await supabase.rpc("is_admin");
    if (error || isAdmin !== true) return null;
    return { id: claims.sub, email: (claims.email as string | undefined) ?? null, method: "supabase" };
  }
  if (env().APP_MODE === "live") return null;
  const jar = await cookies();
  return verifyDemoCookie(jar.get(DEMO_COOKIE)?.value) ? { id: "demo-owner", email: null, method: "demo" } : null;
}

/** Use in every admin page, server action and admin route handler. */
export async function requireAdmin(): Promise<string> {
  const admin = await getAdmin();
  if (!admin) redirect("/auth/login");
  return admin.email ?? admin.id;
}

export async function startDemoSession(password: string): Promise<boolean> {
  if (supabaseAuthEnabled() || env().APP_MODE === "live") return false;
  if (!safeEqual(password, env().ADMIN_DEMO_PASSWORD)) return false;
  (await cookies()).set(DEMO_COOKIE, signDemoCookie(Date.now() + DEMO_TTL_MS), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEMO_TTL_MS / 1000,
  });
  return true;
}

export async function endDemoSession() {
  (await cookies()).delete(DEMO_COOKIE);
}
