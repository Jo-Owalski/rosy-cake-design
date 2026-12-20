import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, StatusBadge, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { formatCAD } from "@/lib/domain/money";
import type { Category, Product } from "@/lib/db/types";
import { removeProductImageAction, saveCategoryAction, saveProductAction, uploadProductImageAction } from "../_actions/catalogue";

export const metadata = { title: "Catalogue" };

function ProductForm({ p, categories }: { p?: Product; categories: Category[] }) {
  const id = p?.id ?? "new";
  return (
    <form action={saveProductAction.bind(null, p?.id ?? null)} className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-2"><Label htmlFor={`${id}-name`}>Name</Label><Input id={`${id}-name`} name="name" defaultValue={p?.name} required /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-cat`}>Category</Label>
        <select id={`${id}-cat`} name="category" defaultValue={p?.category} className={selectClass}>{categories.map((c) => <option key={c.id} value={c.slug}>{c.name} ({c.service === "standard" ? "order online" : "by quote"})</option>)}</select>
      </div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-summary`}>Summary</Label><Input id={`${id}-summary`} name="summary" defaultValue={p?.summary} maxLength={200} /></div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-desc`}>Description</Label><Textarea id={`${id}-desc`} name="description" defaultValue={p?.description} /></div>
      <div className="grid gap-2 md:col-span-2"><Label htmlFor={`${id}-var`}>Sizes and prices: label | servings | price (order-online categories)</Label>
        <Textarea id={`${id}-var`} name="variants" className="font-mono text-sm" defaultValue={p?.variants.map((v) => `${v.label} | ${v.servings} | ${(v.priceCents / 100).toFixed(2)}`).join("\n")} placeholder={'6" round | 8–10 servings | 65.00'} />
      </div>
      <div className="grid gap-2"><Label htmlFor={`${id}-flav`}>Flavours (comma separated)</Label><Input id={`${id}-flav`} name="flavours" defaultValue={p?.flavours.join(", ")} /></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-all`}>Allergen note</Label><Input id={`${id}-all`} name="allergenNote" defaultValue={p?.allergenNote ?? "Contains wheat, eggs and dairy."} /></div>
      <div className="grid grid-cols-3 gap-3 md:col-span-2">
        <div className="grid gap-2"><Label htmlFor={`${id}-lead`}>Notice (days)</Label><Input id={`${id}-lead`} name="leadTimeDays" type="number" min={0} defaultValue={p?.leadTimeDays ?? ""} placeholder="default" /></div>
        <div className="grid gap-2"><Label htmlFor={`${id}-dep`}>Deposit %</Label><Input id={`${id}-dep`} name="depositPct" type="number" min={0} max={100} defaultValue={p?.depositBps != null ? p.depositBps / 100 : ""} placeholder="default" /></div>
        <div className="grid gap-2"><Label htmlFor={`${id}-cap`}>Capacity units</Label><Input id={`${id}-cap`} name="capacityUnits" type="number" min={0} defaultValue={p?.capacityUnits ?? 1} /></div>
      </div>
      <div className="flex flex-wrap gap-5 text-sm md:col-span-2">
        <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={p?.published ?? false} />Published</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={p?.featured} />Featured on home</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="allowsInscription" defaultChecked={p?.allowsInscription} />Allows inscription</label>
      </div>
      <div><Button>{p ? "Save product" : "Create product"}</Button></div>
    </form>
  );
}

export default async function Catalogue() {
  const { products, categories } = await readAdmin((s) => ({ products: s.products, categories: [...s.categories].sort((a, b) => a.position - b.position) }));
  return (
    <>
      <PageHeader title="Catalogue" description="Products, sizes, prices, photos and categories. Changes are live on the storefront as soon as you save." />
      <Tabs defaultValue="products">
        <TabsList><TabsTrigger value="products">Products ({products.length})</TabsTrigger><TabsTrigger value="categories">Categories ({categories.length})</TabsTrigger></TabsList>
        <TabsContent value="products" className="mt-4 grid gap-3">
          {products.map((p) => (
            <details key={p.id} className="group border border-line bg-card">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
                <span className="font-medium">{p.name}</span>
                <span className="text-xs text-muted-foreground">{categories.find((c) => c.slug === p.category)?.name ?? p.category}</span>
                <span className="ml-auto flex items-center gap-2 text-sm">
                  {p.pricing === "fixed" ? `from ${formatCAD(Math.min(...p.variants.map((v) => v.priceCents)))}` : "by quote"}
                  <StatusBadge status={p.published ? "published" : "draft"} />
                </span>
              </summary>
              <div className="grid gap-6 border-t border-line p-4">
                <ProductForm p={p} categories={categories} />
                <div>
                  <p className="mb-2 text-sm font-medium">Photos</p>
                  <div className="flex flex-wrap gap-3">
                    {p.images.map((img) => (
                      <div key={img.id} className="w-28 text-xs">
                        <div className="relative aspect-[4/5] overflow-hidden bg-shell"><Image src={img.src} alt={img.alt} fill sizes="112px" className="object-cover" /></div>
                        <form action={removeProductImageAction.bind(null, p.id, img.id)}><button className="mt-1 underline">Remove</button></form>
                      </div>
                    ))}
                  </div>
                  <form action={uploadProductImageAction.bind(null, p.id)} className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="grid gap-1"><Label htmlFor={`${p.id}-img`} className="text-xs">Photo (JPEG, PNG, WebP, max 8 MB)</Label><Input id={`${p.id}-img`} name="image" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
                    <div className="grid gap-1"><Label htmlFor={`${p.id}-alt`} className="text-xs">Alt text</Label><Input id={`${p.id}-alt`} name="alt" required placeholder="Two-tier ivory cake with roses" /></div>
                    <Button size="sm" variant="outline">Upload</Button>
                  </form>
                </div>
              </div>
            </details>
          ))}
          <Card className="mt-4">
            <CardHeader><CardTitle>New product</CardTitle></CardHeader>
            <CardContent><ProductForm categories={categories} /></CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="categories" className="mt-4 grid gap-3">
          {[...categories, null].map((c) => (
            <Card key={c?.id ?? "new"} className="py-4">
              <CardContent>
                <form action={saveCategoryAction.bind(null, c?.id ?? null)} className="grid items-end gap-3 md:grid-cols-[1fr_1.5fr_10rem_5rem_auto_auto]">
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-n`}>{c ? "Name" : "New category"}</Label><Input id={`${c?.id ?? "nc"}-n`} name="name" defaultValue={c?.name} required /></div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-d`}>Description</Label><Input id={`${c?.id ?? "nc"}-d`} name="description" defaultValue={c?.description} /></div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-s`}>Sold as</Label>
                    <select id={`${c?.id ?? "nc"}-s`} name="service" defaultValue={c?.service ?? "standard"} className={selectClass}><option value="standard">Order online</option><option value="custom">Custom quote</option><option value="catering">Catering quote</option></select>
                  </div>
                  <div className="grid gap-1"><Label className="text-xs" htmlFor={`${c?.id ?? "nc"}-p`}>Order</Label><Input id={`${c?.id ?? "nc"}-p`} name="position" type="number" min={0} defaultValue={c?.position ?? categories.length} /></div>
                  <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="published" defaultChecked={c?.published ?? true} />Visible</label>
                  <Button size="sm" variant={c ? "outline" : "default"}>{c ? "Save" : "Add"}</Button>
                </form>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </>
  );
}
