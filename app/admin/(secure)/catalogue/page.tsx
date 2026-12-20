import { readState } from "@/lib/data";
import { Card, Flash, PageTitle } from "@/components/admin";
import { productAction } from "../../actions";

export const metadata = { title: "Catalogue" };

export default async function Catalogue({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const products = await readState((s) => s.products);
  return (
    <>
      <PageTitle title="Catalogue" />
      <Flash msg={sp.msg} error={sp.error} />
      <p className="mb-6 text-sm text-muted">Changes apply immediately to the storefront and to new orders. Existing orders keep their price snapshot. Photo upload arrives with Supabase Storage (see TASKS.md).</p>
      <div className="grid gap-5 lg:grid-cols-2">
        {products.map((p) => (
          <Card key={p.id}>
            <form action={productAction.bind(null, p.id)} className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider text-muted">{p.category} · {p.pricing === "quote" ? "by quote" : "fixed price"}</span>
                <span className="flex gap-3 text-sm">
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="published" defaultChecked={p.published} /> Published</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="featured" defaultChecked={p.featured} /> Featured</label>
                </span>
              </div>
              <div className="field"><label htmlFor={`n-${p.id}`}>Name</label><input id={`n-${p.id}`} name="name" defaultValue={p.name} className="input" /></div>
              <div className="field"><label htmlFor={`s-${p.id}`}>Summary</label><input id={`s-${p.id}`} name="summary" defaultValue={p.summary} className="input" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="field"><label htmlFor={`l-${p.id}`}>Lead time (days)</label><input id={`l-${p.id}`} name="leadTimeDays" type="number" min={0} defaultValue={p.leadTimeDays ?? 0} className="input" /></div>
                {p.variants.map((v) => (
                  <div key={v.id} className="field"><label htmlFor={`v-${v.id}`}>{v.label} (CAD)</label><input id={`v-${v.id}`} name="variantPrice" defaultValue={(v.priceCents / 100).toFixed(2)} className="input" /></div>
                ))}
              </div>
              <div><button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm">Save</button></div>
            </form>
          </Card>
        ))}
      </div>
    </>
  );
}
