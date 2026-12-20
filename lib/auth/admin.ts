import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/config/env";
import { hmacHex, safeEqual } from "@/lib/domain/tokens";

const COOKIE = "rcd_admin";
const TTL_MS = 12 * 60 * 60 * 1000;

/**
 * Mock-mode owner session: a signed, http-only cookie unlocked by ADMIN_DEMO_PASSWORD.
 * Live mode replaces this with Supabase Auth (invite-only, MFA recommended) — see TASKS.md.
 */
function sign(exp: number) {
  return `${exp}.${hmacHex(env().SESSION_SECRET, `admin:${exp}`)}`;
}

export function verifyAdminCookie(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [expStr, mac] = value.split(".");
  const exp = Number(expStr);
  if (!exp || exp < now || !mac) return false;
  return safeEqual(mac, hmacHex(env().SESSION_SECRET, `admin:${exp}`));
}

export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verifyAdminCookie(jar.get(COOKIE)?.value);
}

export async function requireAdmin(): Promise<string> {
  if (!(await isAdmin())) redirect("/admin/login");
  return "owner";
}

export async function startAdminSession(password: string): Promise<boolean> {
  if (!safeEqual(password, env().ADMIN_DEMO_PASSWORD)) return false;
  const jar = await cookies();
  jar.set(COOKIE, sign(Date.now() + TTL_MS), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TTL_MS / 1000 });
  return true;
}

export async function endAdminSession() {
  (await cookies()).delete(COOKIE);
}
