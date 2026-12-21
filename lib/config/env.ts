import "server-only";
import { z } from "zod";

/**
 * Bootstrap configuration. Only secrets that cannot live in the database belong here.
 * Business settings, catalogue, brand and AI model are edited in /admin/settings.
 */
const schema = z.object({
  APP_MODE: z.enum(["mock", "live"]).default("mock"),
  LIVE_SENDS_ENABLED: z.enum(["true", "false"]).default("false"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(32).default("dev-only-session-secret-change-me-0000000000"),
  ADMIN_DEMO_PASSWORD: z.string().min(8).default("demo-owner-pass"),
  CRON_SECRET: z.string().min(16).default("dev-only-cron-secret-0000"),
  MOCK_WEBHOOK_SECRET: z.string().min(16).default("dev-only-mock-webhook-secret"),
  ENCRYPTION_MASTER_KEY: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  SUPABASE_SECRET_KEY: z.string().optional(),
  MOCK_DATA_DIR: z.string().default(".data"),
  /** Live site open to the public. Until "true": noindex everywhere, an "opening soon" notice, no orders. */
  SITE_OPEN: z.enum(["true", "false"]).default("false"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  // Empty values (e.g. a plain copy of .env.example) count as "not set".
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined && v.trim() !== ""));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  const value = parsed.data;
  if (value.APP_MODE === "live") {
    const missing = (["ENCRYPTION_MASTER_KEY", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"] as const).filter(
      (k) => !value[k],
    );
    if (missing.length) throw new Error(`Live mode requires: ${missing.join(", ")}`);
    if (value.SESSION_SECRET.startsWith("dev-only") || value.CRON_SECRET.startsWith("dev-only")) {
      throw new Error("Live mode requires real SESSION_SECRET and CRON_SECRET");
    }
  }
  cached = value;
  return value;
}

export const isMock = () => env().APP_MODE === "mock";
/** Demo mode is always open; a live site opens only when SITE_OPEN=true (owner's decision at launch). */
export const siteOpen = () => env().APP_MODE !== "live" || env().SITE_OPEN === "true";
/** Real outbound messages and charges need live mode AND an explicit switch. */
export const liveSendsAllowed = () => env().APP_MODE === "live" && env().LIVE_SENDS_ENABLED === "true";

/** Tests only: re-read process.env on the next env() call. */
export function resetEnvCache() {
  cached = undefined;
}
