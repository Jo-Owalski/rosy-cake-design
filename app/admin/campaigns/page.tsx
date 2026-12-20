import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { MockNote, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { audience } from "@/lib/services/campaigns";
import type { Campaign } from "@/lib/db/types";
import { queueCampaignAction, saveCampaignAction, testCampaignAction } from "../_actions/customers";

export const metadata = { title: "Campaigns" };

function CampaignForm({ c }: { c?: Campaign }) {
  const id = c?.id ?? "new";
  return (
    <form action={saveCampaignAction.bind(null, c?.id ?? null)} className="grid gap-3 md:grid-cols-2">
      <div className="grid gap-2"><Label htmlFor={`${id}-n`}>Name</Label><Input id={`${id}-n`} name="name" defaultValue={c?.name} required /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-c`}>Channel</Label><select id={`${id}-c`} name="channel" defaultValue={c?.channel ?? "email"} className={selectClass}><option value="email">Email</option><option value="whatsapp">WhatsApp (approved marketing template)</option></select></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-s`}>Email subject</Label><Input id={`${id}-s`} name="subject" defaultValue={c?.subject} /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-t`}>WhatsApp template name</Label><Input id={`${id}-t`} name="templateName" defaultValue={c?.templateName ?? ""} placeholder="spring_offer" /></div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-b`}>Message (email must say how to unsubscribe)</Label><Textarea id={`${id}-b`} name="body" defaultValue={c?.body} required className="min-h-28" /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-g`}>Audience tags (empty = everyone with consent)</Label><Input id={`${id}-g`} name="tags" defaultValue={c?.segment.tags.join(", ")} /></div>
      <div className="self-end"><Button variant={c ? "outline" : "default"}>Save draft</Button></div>
    </form>
  );
}

export default async function Campaigns() {
  const rows = await readAdmin((s) =>
    s.campaigns.map((c) => ({
      c,
      audienceCount: audience(s, c).length,
      sent: s.campaignRecipients.filter((r) => r.campaignId === c.id && r.status === "sent").length,
      skipped: s.campaignRecipients.filter((r) => r.campaignId === c.id && r.status === "skipped_no_consent").length,
      failed: s.campaignRecipients.filter((r) => r.campaignId === c.id && r.status === "failed").length,
    })),
  );
  return (
    <>
      <PageHeader title="Campaigns" description="Email or WhatsApp marketing to contacts who opted in. Consent is checked again for each person at send time." />
      <div className="mb-6"><MockNote>WhatsApp marketing uses Meta&apos;s Marketing Messages API (the Cloud API marketing path is being retired on 2027-10-13). Templates must be approved in Meta first. In mock mode nothing is sent.</MockNote></div>
      <div className="grid gap-4">
        {rows.map(({ c, audienceCount, sent, skipped, failed }) => (
          <Card key={c.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">{c.name} <StatusBadge status={c.status} /> <span className="text-sm font-normal text-muted-foreground">{c.channel}</span></CardTitle>
              <CardDescription>{c.status === "draft" ? `${audienceCount} contact(s) currently match with consent.` : `Sent ${sent} · skipped (consent withdrawn) ${skipped} · failed ${failed}`}</CardDescription>
            </CardHeader>
            {c.status === "draft" && (
              <CardContent className="grid gap-4">
                <CampaignForm c={c} />
                <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                  {c.channel === "email" && <form action={testCampaignAction.bind(null, c.id)}><Button size="sm" variant="outline">Send test to me</Button></form>}
                  <ConfirmForm action={queueCampaignAction.bind(null, c.id)} trigger={`Send to ${audienceCount}`} triggerVariant="default" title={`Send “${c.name}” to ${audienceCount} people?`} description="Messages go out in small batches from the scheduled job. Anyone who withdraws consent before their turn is skipped. This cannot be undone once sent." confirmLabel="Confirm and queue">
                    <input type="hidden" name="confirmedCount" value={audienceCount} />
                  </ConfirmForm>
                </div>
              </CardContent>
            )}
          </Card>
        ))}
        <Card>
          <CardHeader><CardTitle>New campaign</CardTitle></CardHeader>
          <CardContent><CampaignForm /></CardContent>
        </Card>
      </div>
    </>
  );
}
