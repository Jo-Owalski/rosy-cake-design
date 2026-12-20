import { NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { safeEqual } from "@/lib/domain/tokens";
import { getStore } from "@/lib/db";
import { getEmailProvider } from "@/lib/providers";
import { runDueReminders } from "@/lib/services/reminders";

/** Vercel Cron calls this with Authorization: Bearer $CRON_SECRET. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${env().CRON_SECRET}`)) return new Response("Unauthorized", { status: 401 });
  const email = getEmailProvider();
  const result = await runDueReminders(getStore(), (m) => email.send(m));
  return NextResponse.json({ provider: email.name, ...result });
}
