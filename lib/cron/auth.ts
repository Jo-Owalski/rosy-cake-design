import "server-only";
import { env } from "@/lib/config/env";
import { safeEqual } from "@/lib/domain/tokens";

/** Vercel Cron sends Authorization: Bearer $CRON_SECRET. Anything else is refused. */
export function cronAuthorized(req: Request) {
  return safeEqual(req.headers.get("authorization") ?? "", `Bearer ${env().CRON_SECRET}`);
}
