import Image from "next/image";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableToolbar } from "@/components/admin/data-table/toolbar";
import { Pagination, SortHeader, TableEmpty } from "@/components/admin/data-table/parts";
import { RowActions, type RowAction } from "@/components/admin/data-table/row-actions";
import { listProducts, minPrice } from "@/lib/services/admin-lists";
import { withLocale } from "@/lib/i18n/config";
import { PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { FormDialog, StickyFormFooter } from "@/components/admin/form-dialog";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { FormActions, PercentInput, SubmitButton, SwitchField } from "@/components/admin/fields";
import { requireAdmin } from "@/lib/auth/admin";
import { pageRepos } from "@/lib/db/repos";
import type { Category, Product } from "@/lib/db/types";
import { removeProductImageAction, moveProductImageAction, saveProductImageAltAction, saveCategoryAction, saveProductAction, uploadProductImageAction } from "../_actions/catalogue";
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
        <div className="grid gap-2"><Label htmlFor={`${id}-dep`}>{t.depositPct}</Label><PercentInput id={`${id}-dep`} name="depositPct" defaultValue={p?.depositBps != null ? p.depositBps / 100 : ""} placeholder={t.defaultPlaceholder} /></div>
        <div className="grid gap-2"><Label htmlFor={`${id}-cap`}>{t.capacity}</Label><Input id={`${id}-cap`} name="capacityUnits" type="number" min={0} defaultValue={p?.capacityUnits ?? 1} /></div>
      </div>
      <div className="flex flex-wrap gap-5 text-sm md:col-span-2">
        <SwitchField idPrefix={id} name="published" label={t.published} defaultChecked={p?.published ?? false} />
        <SwitchField idPrefix={id} name="featured" label={t.featured} defaultChecked={p?.featured} />
        <SwitchField idPrefix={id} name="allowsInscription" label={t.inscription} defaultChecked={p?.allowsInscription} />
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
      <StickyFormFooter><SubmitButton className="ml-auto">{p ? t.save : t.create}</SubmitButton></StickyFormFooter>
    </form>
  );
}

function ProductPhotos({ p, t, cancel }: { p: Product; t: CatT; cancel: string }) {
  return (
    <div className="border-t border-line pt-4">
      <p className="text-sm font-medium">{t.photos}</p>
      <p className="mb-2 text-xs text-muted-foreground">{t.photosHint}</p>
      <div className="flex flex-wrap gap-4">
        {p.images.map((img, i) => (
          <div key={img.id} className="grid w-44 gap-1.5 text-xs">
            <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-shell">
              <Image src={img.src} alt={img.alt} fill sizes="176px" className="object-cover" />
              {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-rose px-2 py-0.5 text-[11px] font-semibold text-white">{t.cover}</span>}
            </div>
            <div className="flex flex-wrap gap-1">
              <form action={moveProductImageAction.bind(null, p.id, img.id, "up")}><SubmitButton size="sm" variant="outline" className="h-8 px-2" disabled={i === 0} aria-label={t.moveLeft}>←</SubmitButton></form>
              <form action={moveProductImageAction.bind(null, p.id, img.id, "down")}><SubmitButton size="sm" variant="outline" className="h-8 px-2" disabled={i === p.images.length - 1} aria-label={t.moveRight}>→</SubmitButton></form>
              {i > 0 && <form action={moveProductImageAction.bind(null, p.id, img.id, "first")}><SubmitButton size="sm" variant="outline" className="h-8 px-2">{t.makeCover}</SubmitButton></form>}
            </div>
            <form action={saveProductImageAltAction.bind(null, p.id, img.id)} className="grid gap-1">
              <Input name="alt" defaultValue={img.alt} required aria-label={t.alt} className="h-8 text-xs" />
              <Input name="altFr" lang="fr" defaultValue={p.fr?.imageAlts?.[img.id] ?? ""} aria-label={t.altFr} placeholder={t.altFr} className="h-8 text-xs" />
              <SubmitButton size="sm" variant="ghost" className="h-7 justify-self-start px-2">{t.saveAlt}</SubmitButton>
            </form>
            <div><ConfirmForm action={removeProductImageAction.bind(null, p.id, img.id)} trigger={t.remove} triggerVariant="ghost" title={t.removePhotoTitle} description={t.removePhotoDescription} confirmLabel={t.remove} cancelLabel={cancel} destructive /></div>
          </div>
        ))}
      </div>
      <form action={uploadProductImageAction.bind(null, p.id)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <div className="grid gap-1"><Label htmlFor={`${p.id}-img`} className="text-xs">{t.photoLabel}</Label><Input id={`${p.id}-img`} name="image" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
        <div className="grid gap-1"><Label htmlFor={`${p.id}-alt`} className="text-xs">{t.alt}</Label><Input id={`${p.id}-alt`} name="alt" required placeholder={t.altPlaceholder} /></div>
        <div className="grid gap-1"><Label htmlFor={`${p.id}-altfr`} className="text-xs">{t.altFr}</Label><Input id={`${p.id}-altfr`} name="altFr" lang="fr" placeholder={t.altFrPlaceholder} /></div>
        <SubmitButton size="sm" variant="outline">{t.upload}</SubmitButton>
      </form>
    </div>
  );
}

function CategoryForm({ c, categories, t, a }: { c?: Category; categories: Category[]; t: CatT; a: AdminDictionary }) {
  const id = c?.id ?? "nc";
  return (
    <form action={saveCategoryAction.bind(null, c?.id ?? null)} className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1"><Label htmlFor={`${id}-n`}>{t.name}</Label><Input id={`${id}-n`} name="name" defaultValue={c?.name} required /></div>
      <div className="grid gap-1"><Label htmlFor={`${id}-nfr`}>{t.name} (FR)</Label><Input id={`${id}-nfr`} name="nameFr" lang="fr" defaultValue={c?.fr?.name} /></div>
      <div className="grid gap-1"><Label htmlFor={`${id}-d`}>{t.descriptionLabel}</Label><Input id={`${id}-d`} name="description" defaultValue={c?.description} /></div>
      <div className="grid gap-1"><Label htmlFor={`${id}-dfr`}>{t.descriptionLabel} (FR)</Label><Input id={`${id}-dfr`} name="descriptionFr" lang="fr" defaultValue={c?.fr?.description} /></div>
      <div className="grid gap-1"><Label htmlFor={`${id}-s`}>{t.soldAs}</Label>
        <select id={`${id}-s`} name="service" defaultValue={c?.service ?? "standard"} className={selectClass}><option value="standard">{t.serviceStandard}</option><option value="custom">{t.serviceCustom}</option><option value="catering">{t.serviceCatering}</option></select>
      </div>
      <div className="grid gap-1"><Label htmlFor={`${id}-p`}>{t.position}</Label><Input id={`${id}-p`} name="position" type="number" min={0} defaultValue={c?.position ?? categories.length} /></div>
      <SwitchField idPrefix={id} name="published" label={t.visible} defaultChecked={c?.published ?? true} className="sm:col-span-2" />
      <FormActions><SubmitButton>{c ? a.common.save : t.add}</SubmitButton></FormActions>
    </form>
  );
}

export default async function Catalogue({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.catalogue;
  const tb = a.table;
  const formatCAD = (c: number) => formatMoney(c, locale);
  await requireAdmin();
  const catalogue = (await pageRepos()).catalogue;
  const [products, categories] = await Promise.all([catalogue.listProducts(), catalogue.listCategories()]);
  const list = listProducts({ products }, sp);
  const count = products.length;
  const base = withLocale(locale, "/admin/catalogue");
  const keys = ["q", "category", "published", "pricing", "sort"] as const;
  const params = Object.fromEntries(keys.map((k) => [k, sp[k]]));
  const sortProps = { current: list.sort, base, params, sortLabel: tb.sortBy };
  const catName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
  const price = (p: Product) => (p.pricing === "fixed" ? fmt(t.from, { price: formatCAD(minPrice(p)) }) : t.byQuote);
  const actions = (p: Product): RowAction[] => [
    { kind: "dialog", sheet: true, label: tb.edit, title: p.name, content: <div className="grid gap-6"><ProductForm p={p} categories={categories} t={t} /><ProductPhotos p={p} t={t} cancel={a.common.cancel} /></div> },
    ...(p.published ? [{ kind: "link" as const, label: t.viewOnSite, href: withLocale(locale, `/menu/${p.slug}`) }] : []),
  ];
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <div className="flex flex-wrap gap-2">
          <FormDialog kind="sheet" trigger={t.newProduct} title={t.newProduct} triggerVariant="default" triggerSize="default">
            <ProductForm categories={categories} t={t} />
          </FormDialog>
          <FormDialog trigger={t.newCategory} title={t.newCategory} triggerSize="default">
            <CategoryForm categories={categories} t={t} a={a} />
          </FormDialog>
        </div>
      </PageHeader>
      <Tabs defaultValue="products">
        <TabsList><TabsTrigger value="products">{fmt(t.products, { n: count })}</TabsTrigger><TabsTrigger value="categories">{fmt(t.categories, { n: categories.length })}</TabsTrigger></TabsList>
        <TabsContent value="products" className="mt-4">
          <DataTableToolbar
            searchLabel={a.common.search}
            searchPlaceholder={t.searchPlaceholder}
            resetLabel={tb.reset}
            filters={[
              { key: "category", label: tb.category, options: [{ value: "", label: tb.allCategories }, ...categories.map((c) => ({ value: c.slug, label: c.name }))] },
              { key: "published", label: tb.published, options: [{ value: "", label: tb.any }, { value: "yes", label: tb.yes }, { value: "no", label: tb.no }] },
              { key: "pricing", label: tb.pricing, options: [{ value: "", label: tb.any }, { value: "fixed", label: tb.priceFixed }, { value: "quote", label: tb.priceQuote }] },
            ]}
          />
          {list.total === 0 ? (
            <TableEmpty>{tb.noResults}</TableEmpty>
          ) : (
            <>
              <div className="hidden overflow-auto rounded-lg border border-line bg-card md:block">
                <Table>
                  <TableHeader className="bg-muted/60">
                    <TableRow>
                      <TableHead><SortHeader label={a.common.name} sortKey="name" {...sortProps} /></TableHead>
                      <TableHead><SortHeader label={tb.category} sortKey="category" {...sortProps} /></TableHead>
                      <TableHead>{t.sizesCount}</TableHead>
                      <TableHead><SortHeader label={tb.price} sortKey="price" {...sortProps} /></TableHead>
                      <TableHead>{a.common.status}</TableHead>
                      <TableHead className="w-12"><span className="sr-only">{tb.actions}</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.rows.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <span className="block font-medium">{p.name}</span>
                          {p.fr?.name ? <span className="block text-xs text-muted-foreground" lang="fr">{p.fr.name}</span> : <span className="block text-xs text-rose-deep">{t.missingFr}</span>}
                        </TableCell>
                        <TableCell className="text-xs">{catName(p.category)}</TableCell>
                        <TableCell className="tabular-nums">{p.variants.length}</TableCell>
                        <TableCell className="text-sm">{price(p)}</TableCell>
                        <TableCell className="flex flex-wrap gap-1"><StatusBadge status={p.published ? "published" : "draft"} />{p.featured && <Badge variant="outline" className="border-line font-normal">{t.featured}</Badge>}</TableCell>
                        <TableCell><RowActions label={fmt(tb.actionsFor, { name: p.name })} actions={actions(p)} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="grid gap-2 md:hidden">
                {list.rows.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-2 rounded-lg border border-line bg-card p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{catName(p.category)} · {price(p)}</p>
                      <div className="mt-1.5"><StatusBadge status={p.published ? "published" : "draft"} /></div>
                    </div>
                    <RowActions label={fmt(tb.actionsFor, { name: p.name })} actions={actions(p)} />
                  </li>
                ))}
              </ul>
              <Pagination page={list.page} pages={list.pages} total={list.total} base={base} params={params} labels={{ total: tb.productsTotal, page: tb.page, previous: tb.previous, next: tb.next }} />
            </>
          )}
        </TabsContent>
        <TabsContent value="categories" className="mt-4 grid gap-2">
          {categories.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card px-4 py-3">
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-muted-foreground">{c.service === "standard" ? t.serviceStandard : c.service === "custom" ? t.serviceCustom : t.serviceCatering}</span>
              {!c.fr?.name && <span className="text-xs text-rose-deep">{t.missingFr}</span>}
              <span className="ml-auto flex items-center gap-2">
                <StatusBadge status={c.published ? "published" : "draft"} />
                <FormDialog trigger={a.common.edit} title={c.name}>
                  <CategoryForm c={c} categories={categories} t={t} a={a} />
                </FormDialog>
              </span>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </>
  );
}
