import { SubmitButton } from "@/components/admin/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableToolbar } from "@/components/admin/data-table/toolbar";
import { Pagination, SortHeader, TableEmpty } from "@/components/admin/data-table/parts";
import { RowActions, type RowAction } from "@/components/admin/data-table/row-actions";
import { listCampaigns } from "@/lib/services/admin-lists";
import { FormActions } from "@/components/admin/fields";
import { TemplatePicker, type TemplateOption } from "@/components/admin/template-picker";
import { fillTemplate } from "@/lib/i18n/messages";
import { templateVariableCount } from "@/lib/domain/whatsapp-templates";
import { withLocale } from "@/lib/i18n/config";
import { FormDialog, StickyFormFooter } from "@/components/admin/form-dialog";
import { MockNote, PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { pageStoreFor } from "@/lib/db/repos";
import { audience } from "@/lib/services/campaigns";
import type { Campaign } from "@/lib/db/types";
import { queueCampaignAction, saveCampaignAction, testCampaignAction } from "../_actions/customers";
import { fmt, formatInstantDate } from "@/lib/i18n/format";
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
      <TemplatePicker id={`${id}-t`} options={ctx.templates} defaultValue={c?.templateName} defaultParams={c?.templateParams} labels={{ label: t.template, none: t.templateNone, hint: t.templateHint, manage: t.templateManage, manageHref: ctx.templatesHref, mapping: t.templateMapping, value: t.templateValue, valuesHint: t.templateValuesHint }} />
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

export default async function Campaigns({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.campaigns;
  const tb = a.table;
  await requireAdmin();
  const store = await pageStoreFor({ allCampaigns: true, allContacts: true, whatsappTemplates: true });
  const ctx: FormCtx = store.read((s) => ({
    t,
    templatesHref: withLocale(locale, "/admin/whatsapp-templates"),
    allTags: [...new Set(s.contacts.flatMap((x) => x.tags))].sort(),
    templates: (s.whatsappTemplates ?? []).filter((x) => x.category === "MARKETING").map((x) => ({
      name: x.name,
      label: x.label ?? x.name,
      variables: templateVariableCount(x),
      approved: x.languages.en.status === "approved" && x.languages.fr.status === "approved",
      status: a.templates.statuses[x.languages.en.status === "approved" ? x.languages.fr.status : x.languages.en.status],
      previews: (["en", "fr"] as const).map((l) => ({ lang: l, label: fmt(t.templatePreview, { language: a.languages[l] }), text: fillTemplate(x.languages[l].body, x.languages[l].examples) })),
    })),
  }));
  const { list, stats } = store.read((s) => {
    const list = listCampaigns(s, sp);
    const count = (id: string, st: string) => s.campaignRecipients.filter((r) => r.campaignId === id && r.status === st).length;
    return { list, stats: Object.fromEntries(list.rows.map((c) => [c.id, { audience: audience(s, c).length, sent: count(c.id, "sent"), skipped: count(c.id, "skipped_no_consent"), failed: count(c.id, "failed") }])) };
  });
  const base = withLocale(locale, "/admin/campaigns");
  const keys = ["q", "channel", "status", "sort"] as const;
  const params = Object.fromEntries(keys.map((k) => [k, sp[k]]));
  const sortProps = { current: list.sort, base, params, sortLabel: tb.sortBy };
  const filtered = keys.some((k) => k !== "sort" && sp[k]);
  const reach = (c: Campaign) => (c.status === "draft" ? fmt(t.matching, { n: stats[c.id].audience }) : fmt(t.results, stats[c.id]));
  const actions = (c: Campaign): RowAction[] =>
    c.status !== "draft" ? [] : [
      { kind: "dialog", sheet: true, label: tb.edit, title: c.name, content: <CampaignForm c={c} ctx={ctx} /> },
      ...(c.channel === "email" ? [{ kind: "dialog" as const, label: t.test, title: t.test, content: <form action={testCampaignAction.bind(null, c.id)} className="grid gap-3"><p className="text-sm text-muted-foreground">{t.testHint}</p><FormActions><SubmitButton>{t.test}</SubmitButton></FormActions></form> }] : []),
    ];
  const send = (c: Campaign) =>
    c.status === "draft" ? (
      <ConfirmForm action={queueCampaignAction.bind(null, c.id)} trigger={fmt(t.sendTo, { n: stats[c.id].audience })} triggerVariant="default" title={fmt(t.confirmTitle, { name: c.name, n: stats[c.id].audience })} description={t.confirmDescription} confirmLabel={t.confirm} cancelLabel={a.common.cancel}>
        <input type="hidden" name="confirmedCount" value={stats[c.id].audience} />
      </ConfirmForm>
    ) : null;
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <FormDialog kind="sheet" trigger={t.new} title={t.new} triggerVariant="default" triggerSize="default">
          <CampaignForm ctx={ctx} />
        </FormDialog>
      </PageHeader>
      <div className="mb-4"><MockNote>{t.metaNote}</MockNote></div>
      <DataTableToolbar
        searchLabel={a.common.search}
        searchPlaceholder={t.searchPlaceholder}
        resetLabel={tb.reset}
        filters={[
          { key: "channel", label: tb.channel, options: [{ value: "", label: tb.allChannels }, { value: "email", label: t.channelEmail }, { value: "whatsapp", label: "WhatsApp" }] },
          { key: "status", label: a.common.status, options: [{ value: "", label: tb.any }, ...(["draft", "queued", "sending", "sent"] as const).map((s) => ({ value: s, label: a.status[s as keyof typeof a.status] ?? s }))] },
        ]}
      />
      {list.total === 0 ? (
        <TableEmpty>{filtered ? tb.noResults : t.empty}</TableEmpty>
      ) : (
        <>
          <div className="hidden overflow-auto rounded-lg border border-line bg-card md:block">
            <Table>
              <TableHeader className="bg-muted/60">
                <TableRow>
                  <TableHead><SortHeader label={t.name} sortKey="name" {...sortProps} /></TableHead>
                  <TableHead>{tb.channel}</TableHead>
                  <TableHead>{tb.audience}</TableHead>
                  <TableHead>{a.common.status}</TableHead>
                  <TableHead><SortHeader label={tb.created} sortKey="created" {...sortProps} /></TableHead>
                  <TableHead className="text-right"><span className="sr-only">{tb.actions}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell><span className="block font-medium">{c.name}</span>{c.templateName && <code className="font-mono text-xs text-muted-foreground">{c.templateName}</code>}</TableCell>
                    <TableCell className="text-xs">{c.channel === "email" ? t.channelEmail : "WhatsApp"}</TableCell>
                    <TableCell className="max-w-64 whitespace-normal text-xs text-muted-foreground">{reach(c)}</TableCell>
                    <TableCell><StatusBadge status={c.status} /></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatInstantDate(c.createdAt, locale)}</TableCell>
                    <TableCell><div className="flex items-center justify-end gap-1">{send(c)}{actions(c).length > 0 && <RowActions label={fmt(tb.actionsFor, { name: c.name })} actions={actions(c)} />}</div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="grid gap-2 md:hidden">
            {list.rows.map((c) => (
              <li key={c.id} className="rounded-lg border border-line bg-card p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.channel === "email" ? t.channelEmail : "WhatsApp"} · {reach(c)}</p>
                  </div>
                  {actions(c).length > 0 && <RowActions label={fmt(tb.actionsFor, { name: c.name })} actions={actions(c)} />}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2"><StatusBadge status={c.status} />{send(c)}</div>
              </li>
            ))}
          </ul>
          <Pagination page={list.page} pages={list.pages} total={list.total} base={base} params={params} labels={{ total: tb.campaignsTotal, page: tb.page, previous: tb.previous, next: tb.next }} />
        </>
      )}
    </>
  );
}
