import { FormActions, SubmitButton } from "@/components/admin/fields";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RowActions } from "@/components/admin/data-table/row-actions";
import { PageHeader } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { TEMPLATE_KEYS, TEMPLATE_LOCALES, templateVariables } from "@/lib/domain/whatsapp-templates";
import type { WhatsappTemplateRecord, WhatsappTemplateStatus } from "@/lib/db/types";
import { templateRecord } from "@/lib/services/whatsapp-templates";
import { fmt, formatInstantDate } from "@/lib/i18n/format";
import { fillTemplate, whatsappTemplateLanguage, whatsappTemplateSpecs } from "@/lib/i18n/messages";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";
import { cn } from "@/lib/utils";
import { refreshWhatsappTemplateAction, saveWhatsappTemplateAction, submitWhatsappTemplateAction } from "../_actions/settings";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).templates.title };
}

type T = AdminDictionary["templates"];

/** Muted badges: one accent (approved), neutral for the rest, a quiet warning for rejected. */
const TONE: Record<WhatsappTemplateStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  not_checked: "bg-muted text-muted-foreground",
  pending: "bg-candy-lemon/60 text-ink",
  approved: "bg-sage-soft text-sage",
  rejected: "bg-shell text-rose-deep",
  paused: "bg-muted text-ink",
};

function StatusPill({ status, t }: { status: WhatsappTemplateStatus; t: T }) {
  return <Badge variant="outline" className={cn("border-transparent font-medium", TONE[status])}>{t.statuses[status]}</Badge>;
}

function Preview({ r, t, a }: { r: WhatsappTemplateRecord; t: T; a: AdminDictionary }) {
  return (
    <div className="grid gap-4">
      {TEMPLATE_LOCALES.map((l) => (
        <div key={l} lang={l} className="grid gap-1.5">
          <p className="text-xs font-semibold text-muted-foreground">{fmt(t.preview, { language: a.languages[l] })}</p>
          <p className="max-w-sm rounded-2xl rounded-tl-sm border border-line bg-card px-3 py-2 text-sm leading-relaxed shadow-xs">{fillTemplate(r.languages[l].body, r.languages[l].examples)}</p>
          <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">{r.languages[l].body}</p>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">{t.parameters}: {whatsappTemplateSpecs[r.key].params.map((p, i) => `{{${i + 1}}} ${t.params[p]}`).join(" · ")}</p>
    </div>
  );
}

function EditForm({ r, t, a }: { r: WhatsappTemplateRecord; t: T; a: AdminDictionary }) {
  const count = whatsappTemplateSpecs[r.key].params.length;
  return (
    <form action={saveWhatsappTemplateAction.bind(null, r.key)} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor={`${r.key}-name`}>{t.name}</Label>
        <Input id={`${r.key}-name`} name="name" defaultValue={r.name} required maxLength={512} pattern="[a-z0-9_]+" className="font-mono" aria-describedby={`${r.key}-name-hint`} />
        <p id={`${r.key}-name-hint`} className="text-xs text-muted-foreground">{t.nameHint}</p>
      </div>
      {TEMPLATE_LOCALES.map((l) => (
        <fieldset key={l} className="grid gap-2 rounded-lg border border-line p-3" lang={l}>
          <legend className="px-1 text-sm font-medium">{a.languages[l]} ({whatsappTemplateLanguage[l]})</legend>
          <Label htmlFor={`${r.key}-${l}-body`}>{fmt(t.bodyLabel, { language: a.languages[l] })}</Label>
          <Textarea id={`${r.key}-${l}-body`} name={`${l}_body`} defaultValue={r.languages[l].body} required maxLength={1024} className="min-h-24 font-mono text-sm" />
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: Math.max(count, templateVariables(r.languages[l].body).length) }, (_, i) => (
              <div key={i} className="grid gap-1">
                <Label htmlFor={`${r.key}-${l}-ex${i + 1}`} className="text-xs">{fmt(t.exampleLabel, { n: i + 1, language: a.languages[l] })}</Label>
                <Input id={`${r.key}-${l}-ex${i + 1}`} name={`${l}_ex${i + 1}`} defaultValue={r.languages[l].examples[i] ?? ""} maxLength={200} />
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="text-xs text-muted-foreground">{t.bodyHint}</p>
      <FormActions><SubmitButton>{a.common.save}</SubmitButton></FormActions>
    </form>
  );
}

export default async function WhatsappTemplates() {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.templates;
  const records = await readAdminScope({ whatsappTemplates: true }, (s) => TEMPLATE_KEYS.map((k) => templateRecord(s, k)));
  const date = (iso: string | null) => (iso ? formatInstantDate(iso, locale) : t.never);
  return (
    <>
      <PageHeader title={t.title} description={t.headerNote} />
      <div className="overflow-x-auto rounded-lg border border-line bg-card">
        <Table className="min-w-[860px]">
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead>{t.colName}</TableHead>
              <TableHead>{t.colUse}</TableHead>
              <TableHead>{t.colCategory}</TableHead>
              <TableHead>{t.colLanguage}</TableHead>
              <TableHead>{t.colStatus}</TableHead>
              <TableHead>{t.colSubmitted}</TableHead>
              <TableHead className="text-right">{t.colActions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.map((r) => {
              const item = t.items[r.key];
              const anySubmitted = TEMPLATE_LOCALES.some((l) => r.languages[l].submittedAt);
              const canSubmit = TEMPLATE_LOCALES.some((l) => !["pending", "approved"].includes(r.languages[l].status));
              return TEMPLATE_LOCALES.map((l, i) => (
                <TableRow key={`${r.key}-${l}`} className={cn(i === 0 && "border-t-2 border-t-line")}>
                  {i === 0 && (
                    <>
                      <TableCell rowSpan={2} className="align-top">
                        <p className="font-medium">{item.label}</p>
                        <code className="font-mono text-xs text-muted-foreground">{r.name}</code>
                      </TableCell>
                      <TableCell rowSpan={2} className="max-w-56 align-top text-xs whitespace-normal text-muted-foreground">{item.usedFor}</TableCell>
                      <TableCell rowSpan={2} className="align-top text-xs">{r.category === "UTILITY" ? t.utility : t.marketing}</TableCell>
                    </>
                  )}
                  <TableCell className="text-xs">{a.languages[l]} <span className="text-muted-foreground">({whatsappTemplateLanguage[l]})</span></TableCell>
                  <TableCell>
                    <StatusPill status={r.languages[l].status} t={t} />
                    {r.languages[l].rejectedReason && <p className="mt-1 text-xs text-rose-deep">{fmt(t.reason, { reason: r.languages[l].rejectedReason! })}</p>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{date(r.languages[l].submittedAt)}</TableCell>
                  {i === 0 && (
                    <TableCell rowSpan={2} className="align-top">
                      <div className="flex justify-end">
                        <RowActions
                          label={fmt(t.actionsFor, { name: item.label })}
                          actions={[
                            { kind: "dialog", label: t.previewAction, title: fmt(t.previewTitle, { label: item.label }), content: <Preview r={r} t={t} a={a} /> },
                            { kind: "dialog", sheet: true, label: t.editAction, title: fmt(t.editTemplateTitle, { label: item.label }), content: <EditForm r={r} t={t} a={a} /> },
                            ...(canSubmit || anySubmitted ? [{ kind: "separator" as const }] : []),
                            ...(canSubmit ? [{ kind: "dialog" as const, label: anySubmitted ? t.resubmitAction : t.submitAction, title: fmt(t.submitTitle, { name: r.name }), content: (
                              <form action={submitWhatsappTemplateAction.bind(null, r.key)} className="grid gap-4">
                                <p className="text-sm text-muted-foreground">{t.submitDescription}</p>
                                <FormActions><SubmitButton>{t.submitConfirm}</SubmitButton></FormActions>
                              </form>
                            ) }] : []),
                            ...(anySubmitted ? [{ kind: "dialog" as const, label: t.refreshAction, title: t.refreshAction, content: (
                              <form action={refreshWhatsappTemplateAction.bind(null, r.key)} className="grid gap-4">
                                <p className="text-sm text-muted-foreground">{r.name}</p>
                                <FormActions><SubmitButton>{t.refreshAction}</SubmitButton></FormActions>
                              </form>
                            ) }] : []),
                          ]}
                        />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ));
            })}
          </TableBody>
        </Table>
      </div>
      <p className="mt-4 max-w-3xl text-xs text-muted-foreground">{t.metaNote}</p>
    </>
  );
}
