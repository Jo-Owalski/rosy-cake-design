import { NextResponse } from "next/server";
import { storeFor } from "@/lib/db/repos";
import { getEmailProvider, getWhatsAppProvider } from "@/lib/providers";
import { sendCampaignBatch } from "@/lib/services/campaigns";
import { cronAuthorized } from "@/lib/cron/auth";

/** Sends one bounded batch of queued campaign messages; consent is re-checked per recipient. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const email = await getEmailProvider("marketing");
  const wa = await getWhatsAppProvider();
  const result = await sendCampaignBatch(await storeFor({ allCampaigns: true, whatsappTemplates: true }), {
    email: (m) => email.send(m),
    whatsappMarketing: (to, template, params, lang = "en") => wa.sendMarketingTemplate(to, template, lang, params),
  });
  return NextResponse.json({ email: email.name, whatsapp: wa.name, ...result });
}
