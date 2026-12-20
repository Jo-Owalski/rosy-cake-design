import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { getEmailProvider, getWhatsAppProvider } from "@/lib/providers";
import { runDueReminders } from "@/lib/services/reminders";
import { cronAuthorized } from "@/lib/cron/auth";

/** Daily payment reminders (Vercel Cron). Jobs are claimed once, skipped when paid, never duplicated. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const email = getEmailProvider();
  const wa = getWhatsAppProvider();
  const result = await runDueReminders(getStore(), {
    email: (m) => email.send(m),
    whatsappTemplate: (to, template, params, lang = "en") => wa.sendTemplate(to, template, lang, params),
  });
  return NextResponse.json({ email: email.name, whatsapp: wa.name, ...result });
}
