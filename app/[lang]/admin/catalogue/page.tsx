import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import type { Category, Product } from "@/lib/db/types";
import { removeProductImageAction, saveCategoryAction, saveProductAction, uploadProductImageAction } from "../_actions/catalogue";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).catalogue.title };
}

type CatT = AdminDictionary["catalogue"];

function ProductForm({ p, categories, t }: { p?: Product; categories: Category[]; t: CatT }) {
  const id = p?.id ?? "new";
  return (
    <form action={saveProductAction.bind(null, p?.id ?? null)} className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-2"><Label htmlFor={`${id}-name`}>{t.name}</Label><Input id={`${id}-name`} name="name" defaultValue={p?.name} required /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-cat`}>{t.category}</Label>
        <select id={`${id}-cat`} name="category" defaultValue={p?.category} className={selectClass}>{categories.map((c) => <option key={c.id} value={c.slug}>{c.name} ({c.service === "standard" ? t.orderOnline : t.byQuoteLower})</option>)}</select>
      </div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-summary`}>{t.summary}</Label><Input id={`${id}-summary`} name="summary" defaultValue={p?.summary} maxLength={200} /></div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-desc`}>{t.descriptionLabel}</Label><Textarea id={`${id}-desc`} name="description" defaultValue={p?.description} /></div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-var`}>{t.variants}</Label>
        <Textarea id={`${id}-var`} name="variants" className="font-mono text-sm" defaultValue={p?.variants.map((v) => `${v.label} | ${v.servings} | ${(v.priceCents / 100).toFixed(2)}`).join("\n")} placeholder={'6" round | 8–10 servings | 65.00'} />
      </div>
      <div className="grid gap-2"><Label htmlFor={`${id}-flav`}>{t.flavours}</Label><Input id={`${id}-flav`} name="flavours" defaultValue={p?.flavours.join(", ")} /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-all`}>{t.allergen}</Label><Input id={`${id}-all`} name="allergenNote" defaultValue={p?.allergenNote ?? t.allergenDefault} /></div>
      <div className="grid grid-cols-3 gap-3 md:col-span-2">
        <div className="grid gap-2"><Label htmlFor={`${id}-lead`}>{t.notice}</Label><Input id={`${id}-lead`} name="leadTimeDays" type="number" min={0} defaultValue={p?.leadTimeDays ?? ""} placeholder={t.defaultPlaceholder} /></div>
        <div className="grid gap-2"><Label htmlFor={`${id}-dep`}>{t.depositPct}</Label><Input id={`${id}-dep`} name="depositPct" type="number" min={0} max={100} defaultValue={p?.depositBps != null ? p.depositBps / 100 : ""} placeholder={t.defaultPlaceholder} /></div>
        <div className="grid gap-2"><Label htmlFor={`${id}-cap`}>{t.capacity}</Label><Input id={`${id}-cap`} name="capacityUnits" type="number" min={0} defaultValue={p?.capacityUnits ?? 1} /></div>
      </div>
      <div className="flex flex-wrap gap-5 text-sm md:col-span-2">
        <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={p?.published ?? false} />{t.published}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={p?.featured} />{t.featured}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="allowsInscription" defaultChecked={p?.allowsInscription} />{t.inscription}</label>
      </div>
      <details className="rounded-md border border-line bg-ivory/60 p-3 md:col-span-2" open={!!p?.fr}>
        <summary className="cursor-pointer text-sm font-medium">{t.french}</summary>
        <p className="mt-1 text-xs text-muted-foreground">{t.frenchHint}</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor={`${id}-name-fr`}>{t.name}</Label><Input id={`${id}-name-fr`} name="nameFr" lang="fr" defaultValue={p?.fr?.name} maxLength={80} /></div>
          <div className="grid gap-2"><Label htmlFor={`${id}-all-fr`}>{t.allergen}</Label><Input id={`${id}-all-fr`} name="allergenNoteFr" lang="fr" defaultValue={p?.fr?.allergenNote} maxLength={400} /></div>
          <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-summary-fr`}>{t.summary}</Label><Input id={`${id}-summary-fr`} name="summaryFr" lang="fr" defaultValue={p?.fr?.summary} maxLength={200} /></div>
          <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-desc-fr`}>{t.descriptionLabel}</Label><Textarea id={`${id}-desc-fr`} name="descriptionFr" lang="fr" defaultValue={p?.fr?.description} /></div>
          <div className="grid gap-2"><Label htmlFor={`${id}-var-fr`}>{t.variantsFr}</Label><Textarea id={`${id}-var-fr`} name="variantsFr" lang="fr" className="font-mono text-sm" defaultValue={p?.variants.map((v) => (v.fr?.label || v.fr?.servings ? `${v.fr?.label ?? ""} | ${v.fr?.servings ?? ""}` : "")).join("\n")} placeholder={'Rond 6 po | 8 à 10 portions'} /></div>
          <div className="grid gap-2"><Label htmlFor={`${id}-flav-fr`}>{t.flavoursFr}</Label><Input id={`${id}-flav-fr`} name="flavoursFr" lang="fr" defaultValue={p?.fr?.flavours?.join(", ")} /></div>
        </div>
      </details>
      <div><Button>{p ? t.save : t.create}</Button></div>
    </form>
  );
}

export default async function Catalogue() {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.catalogue;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const { products, categories } = await readAdmin((s) => ({ products: s.products, categories: [...s.categories].sort((a, b) => a.position - b.position) }));
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <Tabs defaultValue="products">
        <TabsList><TabsTrigger value="products">{fmt(t.products, { n: products.length })}</TabsTrigger><TabsTrigger value="categories">{fmt(t.categories, { n: categories.length })}</TabsTrigger></TabsList>
        <TabsContent value="products" className="mt-4 grid gap-3">
          {products.map((p) => (
            <details key={p.id} className="group border border-line bg-card">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
                <span className="font-medium">{p.name}</span>
                <span className="text-xs text-muted-foreground">{categories.find((c) => c.slug === p.category)?.name ?? p.category}</span>
                {!p.fr?.name && <span className="text-xs text-rose-deep">{t.missingFr}</span>}
                <span className="ml-auto flex items-center gap-2 text-sm">
                  {p.pricing === "fixed" ? fmt(t.from, { price: formatCAD(Math.min(...p.variants.map((v) => v.priceCents))) }) : t.byQuote}
                  <StatusBadge status={p.published ? "published" : "draft"} />
                </span>
              </summary>
              <div className="grid gap-6 border-t border-line p-4">
                <ProductForm p={p} categories={categories} t={t} />
                <div>
                  <p className="mb-2 text-sm font-medium">{t.photos}</p>
                  <div className="flex flex-wrap gap-3">
                    {p.images.map((img) => (
                      <div key={img.id} className="w-28 text-xs">
                        <div className="relative aspect-[4/5] overflow-hidden bg-shell"><Image src={img.src} alt={img.alt} fill sizes="112px" className="object-cover" /></div>
                        <form action={removeProductImageAction.bind(null, p.id, img.id)}><button className="mt-1 underline">{t.remove}</button></form>
                      </div>
                    ))}
                  </div>
                  <form action={uploadProductImageAction.bind(null, p.id)} className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="grid gap-1"><Label htmlFor={`${p.id}-img`} className="text-xs">{t.photoLabel}</Label><Input id={`${p.id}-img`} name="image" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
                    <div className="grid gap-1"><Label htmlFor={`${p.id}-alt`} className="text-xs">{t.alt}</Label><Input id={`${p.id}-alt`} name="alt" required placeholder={t.altPlaceholder} /></div>
                    <Button size="sm" variant="outline">{t.upload}</Button>
                  </form>
                </div>
              </div>
            </details>
          ))}
          <Card className="mt-4">
            <CardHeader><CardTitle>{t.newProduct}</CardTitle></CardHeader>
            <CardContent><ProductForm categories={categories} t={t} /></CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="categories" className="mt-4 grid gap-3">
          {[...categories, null].map((c) => (
            <Card key={c?.id ?? "new"} className="py-4">
              <CardContent>
                <form action={saveCategoryAction.bind(null, c?.id ?? null)} className="grid items-end gap-3 md:grid-cols-[1fr_1.5fr_10rem_5rem_auto_auto]">
                  {/* French fields sit on a second row of the same form */}
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-n`}>{c ? t.name : t.newCategory}</Label><Input id={`${c?.id ?? "nc"}-n`} name="name" defaultValue={c?.name} required /></div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-d`}>{t.descriptionLabel}</Label><Input id={`${c?.id ?? "nc"}-d`} name="description" defaultValue={c?.description} /></div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-s`}>{t.soldAs}</Label>
                    <select id={`${c?.id ?? "nc"}-s`} name="service" defaultValue={c?.service ?? "standard"} className={selectClass}><option value="standard">{t.serviceStandard}</option><option value="custom">{t.serviceCustom}</option><option value="catering">{t.serviceCatering}</option></select>
                  </div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-p`}>{t.position}</Label><Input id={`${c?.id ?? "nc"}-p`} name="position" type="number" min={0} defaultValue={c?.position ?? categories.length} /></div>
                  <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="published" defaultChecked={c?.published ?? true} />{t.visible}</label>
                  <Button size="sm" variant={c ? "outline" : "default"}>{c ? a.common.save : t.add}</Button>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-nfr`}>{t.name} (FR)</Label><Input id={`${c?.id ?? "nc"}-nfr`} name="nameFr" lang="fr" defaultValue={c?.fr?.name} /></div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-dfr`}>{t.descriptionLabel} (FR)</Label><Input id={`${c?.id ?? "nc"}-dfr`} name="descriptionFr" lang="fr" defaultValue={c?.fr?.description} /></div>
                </form>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </>
  );
}
