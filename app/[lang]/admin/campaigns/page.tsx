import { SubmitButton } from "@/components/admin/fields";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { TemplatePicker, type TemplateOption } from "@/components/admin/template-picker";
import { fillTemplate } from "@/lib/i18n/messages";
import { withLocale } from "@/lib/i18n/config";
import { FormDialog, StickyFormFooter } from "@/components/admin/form-dialog";
import { MockNote, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { audience } from "@/lib/services/campaigns";
import type { Campaign } from "@/lib/db/types";
import { queueCampaignAction, saveCampaignAction, testCampaignAction } from "../_actions/customers";
import { fmt } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).campaigns.title };
}

type FormCtx = { t: AdminDictionary["campaigns"]; templates: TemplateOption[]; allTags: string[]; templatesHref: string };

function CampaignForm({ c, ctx }: { c?: Campaign; ctx: FormCtx }) {
  const { t } = ctx;
  const id = c?.id ?? "new";
  return (
    <form action={saveCampaignAction.bind(null, c?.id ?? null)} className="grid gap-3 md:grid-cols-2">
      <div className="grid gap-2"><Label htmlFor={`${id}-n`}>{t.name}</Label><Input id={`${id}-n`} name="name" defaultValue={c?.name} required /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-c`}>{t.channel}</Label><select id={`${id}-c`} name="channel" defaultValue={c?.channel ?? "email"} className={selectClass}><option value="email">{t.channelEmail}</option><option value="whatsapp">{t.channelWhatsapp}</option></select></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-s`}>{t.subject}</Label><Input id={`${id}-s`} name="subject" defaultValue={c?.subject} /></div>
      <TemplatePicker id={`${id}-t`} options={ctx.templates} defaultValue={c?.templateName} labels={{ label: t.template, none: t.templateNone, hint: t.templateHint, manage: t.templateManage, manageHref: ctx.templatesHref, mapping: t.templateMapping }} />
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-b`}>{t.body}</Label><Textarea id={`${id}-b`} name="body" defaultValue={c?.body} required className="min-h-28" /></div>
      <fieldset className="grid gap-2 md:col-span-2">
        <legend className="mb-1 text-sm font-medium">{t.tags}</legend>
        {ctx.allTags.length ? (
          <div className="flex flex-wrap gap-2">
            {ctx.allTags.map((tag) => (
              <label key={tag} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-line px-3 text-sm has-[:checked]:border-rose has-[:checked]:bg-shell/60">
                <input type="checkbox" name="tags" value={tag} defaultChecked={c?.segment.tags.includes(tag)} className="size-4 accent-[var(--rose)]" />{tag}
              </label>
            ))}
          </div>
        ) : <p className="text-xs text-muted-foreground">{t.tagsNone}</p>}
        <p className="text-xs text-muted-foreground">{t.tagsHint}</p>
      </fieldset>
      <details className="rounded-md border border-line bg-ivory/60 p-3 md:col-span-2" open={!!c?.fr}>
        <summary className="cursor-pointer text-sm font-medium">{t.french}</summary>
        <div className="mt-3 grid gap-3">
          <div className="grid gap-2"><Label htmlFor={`${id}-sfr`}>{t.subjectFr}</Label><Input id={`${id}-sfr`} name="subjectFr" lang="fr" defaultValue={c?.fr?.subject} /></div>
          <div className="grid gap-2"><Label htmlFor={`${id}-bfr`}>{t.bodyFr}</Label><Textarea id={`${id}-bfr`} name="bodyFr" lang="fr" defaultValue={c?.fr?.body} className="min-h-28" /></div>
        </div>
      </details>
      <StickyFormFooter><SubmitButton className="ml-auto">{t.saveDraft}</SubmitButton></StickyFormFooter>
    </form>
  );
}

export default async function Campaigns() {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.campaigns;
  const ctx: FormCtx = await readAdmin((s) => ({
    t,
    templatesHref: withLocale(locale, "/admin/whatsapp-templates"),
    allTags: [...new Set(s.contacts.flatMap((x) => x.tags))].sort(),
    templates: (s.whatsappTemplates ?? []).filter((x) => x.category === "MARKETING").map((x) => ({
      name: x.name,
      approved: x.languages.en.status === "approved" && x.languages.fr.status === "approved",
      status: a.templates.statuses[x.languages.en.status === "approved" ? x.languages.fr.status : x.languages.en.status],
      previews: (["en", "fr"] as const).map((l) => ({ lang: l, label: fmt(t.templatePreview, { language: a.languages[l] }), text: fillTemplate(x.languages[l].body, x.languages[l].examples) })),
    })),
  }));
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
      <PageHeader title={t.title} description={t.description}>
        <FormDialog kind="sheet" trigger={t.new} title={t.new} triggerVariant="default" triggerSize="default">
          <CampaignForm ctx={ctx} />
        </FormDialog>
      </PageHeader>
      <div className="mb-6"><MockNote>{t.metaNote}</MockNote></div>
      <div className="grid gap-4">
        {rows.map(({ c, audienceCount, sent, skipped, failed }) => (
          <Card key={c.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">{c.name} <StatusBadge status={c.status} /> <span className="text-sm font-normal text-muted-foreground">{c.channel === "email" ? t.channelEmail : "WhatsApp"}</span></CardTitle>
              <CardDescription>{c.status === "draft" ? fmt(t.matching, { n: audienceCount }) : fmt(t.results, { sent, skipped, failed })}</CardDescription>
            </CardHeader>
            {c.status === "draft" && (
              <CardContent className="grid gap-4">
                <div className="flex flex-wrap gap-2">
                  <FormDialog kind="sheet" trigger={a.common.edit} title={c.name}>
                    <CampaignForm c={c} ctx={ctx} />
                  </FormDialog>
                  {c.channel === "email" && <form action={testCampaignAction.bind(null, c.id)}><SubmitButton size="sm" variant="outline">{t.test}</SubmitButton></form>}
                  <ConfirmForm action={queueCampaignAction.bind(null, c.id)} trigger={fmt(t.sendTo, { n: audienceCount })} triggerVariant="default" title={fmt(t.confirmTitle, { name: c.name, n: audienceCount })} description={t.confirmDescription} confirmLabel={t.confirm} cancelLabel={a.common.cancel}>
                    <input type="hidden" name="confirmedCount" value={audienceCount} />
                  </ConfirmForm>
                </div>
              </CardContent>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
