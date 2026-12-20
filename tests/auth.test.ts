import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Minimal cookie jar standing in for next/headers in a unit test.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT:${to}`); } }));

const ENV_KEYS = ["APP_MODE", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "ENCRYPTION_MASTER_KEY", "SESSION_SECRET", "CRON_SECRET", "ADMIN_DEMO_PASSWORD"];
const saved: Record<string, string | undefined> = {};

async function load() {
  vi.resetModules();
  const envMod = await import("@/lib/config/env");
  envMod.resetEnvCache();
  return import("@/lib/auth/admin");
}

describe("owner authorization", () => {
  beforeEach(() => {
    jar.clear();
    for (const k of ENV_KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
    process.env.ADMIN_DEMO_PASSWORD = "correct-horse-battery";
  });
  afterEach(() => {
    for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  });

  it("demo cookie: valid, expired and tampered values", async () => {
    const auth = await load();
    const exp = Date.now() + 60_000;
    const good = auth.signDemoCookie(exp);
    expect(auth.verifyDemoCookie(good)).toBe(true);
    expect(auth.verifyDemoCookie(auth.signDemoCookie(Date.now() - 1))).toBe(false);
    expect(auth.verifyDemoCookie(`${exp + 1}.${good.split(".")[1]}`)).toBe(false);
    expect(auth.verifyDemoCookie(undefined)).toBe(false);
    expect(auth.verifyDemoCookie("garbage")).toBe(false);
  });
  it("anonymous visitors are refused and redirected to login", async () => {
    const auth = await load();
    expect(await auth.getAdmin()).toBeNull();
    await expect(auth.requireAdmin()).rejects.toThrow("REDIRECT:/auth/login");
  });
  it("demo login: wrong password refused, right password grants a session", async () => {
    const auth = await load();
    expect(await auth.startDemoSession("nope")).toBe(false);
    expect(await auth.getAdmin()).toBeNull();
    expect(await auth.startDemoSession("correct-horse-battery")).toBe(true);
    expect((await auth.getAdmin())?.method).toBe("demo");
    await auth.endDemoSession();
    expect(await auth.getAdmin()).toBeNull();
  });
  it("demo login is impossible in live mode, even with a valid cookie", async () => {
    let auth = await load();
    const cookie = auth.signDemoCookie(Date.now() + 60_000);
    process.env.APP_MODE = "live";
    process.env.ENCRYPTION_MASTER_KEY = "k".repeat(44);
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.CRON_SECRET = "c".repeat(20);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "pk";
    process.env.SUPABASE_SECRET_KEY = "sk";
    auth = await load();
    // With Supabase configured, demo cookies are ignored entirely.
    jar.set("rcd_demo_admin", cookie);
    expect(await auth.startDemoSession("correct-horse-battery")).toBe(false);
    expect(auth.supabaseAuthEnabled()).toBe(true);
  });
});
