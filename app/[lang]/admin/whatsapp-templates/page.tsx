import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormDialog } from "@/components/admin/form-dialog";
import { MockNote, PageHeader } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { addDays, localDate } from "@/lib/domain/dates";
import { providerModes } from "@/lib/providers";
import { locales } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import { fillTemplate, whatsappTemplateLanguage, whatsappTemplateSample, whatsappTemplateSpecs, type WhatsappTemplateKey } from "@/lib/i18n/messages";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { saveWhatsappTemplateAction } from "../_actions/settings";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).templates.title };
}

const KEYS: WhatsappTemplateKey[] = ["paymentReminder", "orderUpdate", "marketing"];

export default async function WhatsappTemplates() {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.templates;
  const names = await readAdmin((s) => s.settings.whatsappTemplates);
  const live = providerModes().meta === "live";
  const due = addDays(localDate(), 7);
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <div className="mb-6"><MockNote>{t.metaNote}</MockNote></div>
      <div className="grid gap-4">
        {KEYS.map((key) => {
          const spec = whatsappTemplateSpecs[key];
          const item = t.items[key];
          return (
            <Card key={key}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {item.label}
                  <span className="text-sm font-normal text-muted-foreground">{spec.category === "utility" ? t.utility : t.marketing}</span>
                </CardTitle>
                <CardDescription>{item.usedFor}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 text-sm">
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
                  <dt className="text-muted-foreground">{t.name}</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs">{names[key]}</code>
                    <FormDialog trigger={t.editName} title={fmt(t.editTitle, { label: item.label })} description={t.nameHint}>
                      <form action={saveWhatsappTemplateAction.bind(null, key)} className="grid gap-3">
                        <Label htmlFor={`tpl-${key}`}>{t.name}</Label>
                        <Input id={`tpl-${key}`} name="name" defaultValue={names[key]} required maxLength={80} className="font-mono" />
                        <div><Button>{a.common.save}</Button></div>
                      </form>
                    </FormDialog>
                  </dd>
                  <dt className="text-muted-foreground">{t.category}</dt>
                  <dd>{spec.category === "utility" ? t.utility : t.marketing}</dd>
                  <dt className="text-muted-foreground">{t.languagesLabel}</dt>
                  <dd>{locales.map((l) => `${a.languages[l]} (${whatsappTemplateLanguage[l]})`).join(" · ")}</dd>
                  <dt className="text-muted-foreground">{t.parameters}</dt>
                  <dd><ol className="grid gap-0.5">{spec.params.map((p, i) => <li key={p}><code className="font-mono text-xs">{`{{${i + 1}}}`}</code> {t.params[p]}</li>)}</ol></dd>
                  <dt className="text-muted-foreground">{t.approval}</dt>
                  <dd>{live ? t.notCheckedLive : t.notCheckedMock}</dd>
                </dl>
                <div className="grid gap-3 md:grid-cols-2">
                  {locales.map((l) => (
                    <div key={l} className="grid gap-2 rounded-lg border border-line bg-bone p-3" lang={l}>
                      <p className="text-xs font-semibold text-muted-foreground">{fmt(t.suggested, { language: a.languages[l] })}</p>
                      <p className="font-mono text-xs leading-relaxed">{spec.body[l]}</p>
                      <p className="mt-1 text-xs font-semibold text-muted-foreground">{fmt(t.preview, { language: a.languages[l] })}</p>
                      <p className="rounded-2xl rounded-tl-sm bg-candy-mint px-3 py-2 leading-relaxed text-ink">{fillTemplate(spec.body[l], whatsappTemplateSample(key, l, due))}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
