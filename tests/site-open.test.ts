import { afterEach, describe, expect, it } from "vitest";
import { resetEnvCache, siteOpen } from "@/lib/config/env";

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; resetEnvCache(); });
const set = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  resetEnvCache();
};
const live = { APP_MODE: "live", ENCRYPTION_MASTER_KEY: "x".repeat(44), NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk", SESSION_SECRET: "s".repeat(40), CRON_SECRET: "c".repeat(40) };

describe("opening the live site (SITE_OPEN)", () => {
  it("demo mode is always open", () => {
    set({ APP_MODE: "mock", SITE_OPEN: undefined });
    expect(siteOpen()).toBe(true);
  });
  it("a live site stays closed until SITE_OPEN=true", () => {
    set({ ...live, SITE_OPEN: undefined });
    expect(siteOpen()).toBe(false);
    set({ ...live, SITE_OPEN: "true" });
    expect(siteOpen()).toBe(true);
  });
});
