import { NextResponse } from "next/server";
import { storeFor } from "@/lib/db/repos";
import { getEmailProvider, getWhatsAppProvider } from "@/lib/providers";
import { runDueReminders } from "@/lib/services/reminders";
import { localDate } from "@/lib/domain/dates";
import { signPayToken } from "@/lib/domain/pay-link";
import { env } from "@/lib/config/env";
import { withLocale } from "@/lib/i18n/config";
import { absolute } from "@/lib/seo";
import { cronAuthorized } from "@/lib/cron/auth";

/** Daily payment reminders (Vercel Cron). Jobs are claimed once, skipped when paid, never duplicated. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const email = await getEmailProvider();
  const wa = await getWhatsAppProvider();
  const result = await runDueReminders(await storeFor({ dueRemindersOn: localDate(new Date()) }), {
    email: (m) => email.send(m),
    whatsappTemplate: (to, template, params, lang = "en", suffix) => wa.sendTemplate(to, template, lang, params, suffix),
    payLink: (orderId, locale) => {
      const token = signPayToken(env().SESSION_SECRET, orderId);
      return { token, url: absolute(withLocale(locale, `/pay/${token}`)) };
    },
  });
  return NextResponse.json({ email: email.name, whatsapp: wa.name, ...result });
}
