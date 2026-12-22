import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { FormActions, SubmitButton } from "@/components/admin/fields";
import { PageHeader, selectClass } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { withLocale } from "@/lib/i18n/config";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { deleteRecipeAction, saveRecipeAction, uploadRecipeCoverAction } from "../../_actions/recipes";

function F({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return <div className="grid gap-1.5"><Label htmlFor={id}>{label}</Label>{children}{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>;
}

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).recipes.title };
}

/** One recipe in one language. Ingredients and steps: one per line. */
export default async function RecipeEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.recipes;
  const isNew = id === "new";
  const { r, all } = await readAdminScope({ recipes: true }, (s) => ({ r: isNew ? null : (s.recipes ?? []).find((x) => x.id === id) ?? null, all: s.recipes ?? [] }));
  if (!isNew && !r) notFound();
  const lang = r?.locale ?? (sp.lang === "en" ? "en" : "fr");
  const others = all.filter((x) => x.locale !== lang);
  return (
    <>
      <PageHeader title={r ? r.title : lang === "fr" ? t.newFr : t.newEn} description={lang === "fr" ? t.writingFr : t.writingEn}>
        <Link href={withLocale(locale, "/admin/recipes")} className="text-sm text-rose underline underline-offset-4">← {t.title}</Link>
        {r?.status === "published" && <Link href={withLocale(r.locale, `/recipes/${r.slug}`)} target="_blank" className="text-sm text-rose underline underline-offset-4">{t.view}</Link>}
      </PageHeader>
      <form action={saveRecipeAction.bind(null, r?.id ?? null)} className="grid gap-4 rounded-lg border border-line bg-card p-4 md:grid-cols-2">
        <input type="hidden" name="locale" value={lang} />
        <F id="title" label={t.titleLabel}><Input id="title" name="title" required defaultValue={r?.title} lang={lang} /></F>
        <F id="slug" label={t.slug} hint={t.slugHint}><Input id="slug" name="slug" defaultValue={r?.slug} /></F>
        <div className="md:col-span-2"><F id="summary" label={t.summary}><Textarea id="summary" name="summary" rows={2} defaultValue={r?.summary} lang={lang} /></F></div>
        <div className="grid grid-cols-3 gap-3 md:col-span-2">
          <F id="prepMinutes" label={t.prep}><Input id="prepMinutes" name="prepMinutes" type="number" min={0} max={1440} inputMode="numeric" defaultValue={r?.prepMinutes ?? ""} /></F>
          <F id="cookMinutes" label={t.cook}><Input id="cookMinutes" name="cookMinutes" type="number" min={0} max={1440} inputMode="numeric" defaultValue={r?.cookMinutes ?? ""} /></F>
          <F id="servings" label={t.servings}><Input id="servings" name="servings" defaultValue={r?.servings} lang={lang} /></F>
        </div>
        <F id="ingredients" label={t.ingredients} hint={t.oneLine}><Textarea id="ingredients" name="ingredients" rows={10} defaultValue={r?.ingredients.join("\n")} lang={lang} /></F>
        <F id="steps" label={t.steps} hint={t.oneLine}><Textarea id="steps" name="steps" rows={10} defaultValue={r?.steps.join("\n")} lang={lang} /></F>
        <div className="md:col-span-2"><F id="tips" label={t.tips}><Textarea id="tips" name="tips" rows={3} defaultValue={r?.tips} lang={lang} /></F></div>
        <F id="tags" label={t.tags} hint={t.tagsHint}><Input id="tags" name="tags" defaultValue={r?.tags.join(", ")} /></F>
        <F id="videoUrl" label={t.video} hint={t.videoHint}><Input id="videoUrl" name="videoUrl" type="url" defaultValue={r?.videoUrl ?? ""} /></F>
        <F id="translationOf" label={lang === "fr" ? t.linkEn : t.linkFr} hint={t.linkHint}>
          <select id="translationOf" name="translationOf" defaultValue={r?.translationOf ?? ""} className={selectClass}>
            <option value="">{t.noLink}</option>
            {others.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
        </F>
        <F id="publish" label={a.common.status}>
          <select id="publish" name="publish" defaultValue={r?.status ?? "draft"} className={selectClass}>
            <option value="draft">{a.status.draft}</option>
            <option value="published">{a.status.published}</option>
          </select>
        </F>
        <input type="hidden" name="coverAlt" value={r?.coverAlt ?? ""} />
        <FormActions className="md:col-span-2"><SubmitButton>{t.save}</SubmitButton></FormActions>
      </form>
      {r && (
        <section className="mt-6 grid gap-3 rounded-lg border border-line bg-card p-4">
          <h2 className="font-medium">{t.photo}</h2>
          {r.coverPath && <div className="relative aspect-[4/3] w-60 overflow-hidden rounded-lg bg-shell"><Image src={r.coverPath} alt={r.coverAlt || r.title} fill sizes="240px" className="object-cover" /></div>}
          <form action={uploadRecipeCoverAction.bind(null, r.id)} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <F id="image" label={a.catalogue.photoLabel}><Input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp" required /></F>
            <F id="coverAlt2" label={a.catalogue.alt}><Input id="coverAlt2" name="coverAlt" defaultValue={r.coverAlt} lang={r.locale} /></F>
            <SubmitButton variant="outline">{a.catalogue.upload}</SubmitButton>
          </form>
        </section>
      )}
      {r && (
        <div className="mt-6">
          <ConfirmForm action={deleteRecipeAction.bind(null, r.id)} trigger={t.delete} triggerVariant="ghost" title={t.deleteTitle} description={t.deleteDescription} confirmLabel={t.delete} cancelLabel={a.common.cancel} destructive />
        </div>
      )}
    </>
  );
}
