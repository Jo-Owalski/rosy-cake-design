import Link from "next/link";
import type { Metadata } from "next";
import { ProductImage } from "@/components/product-image";
import { Input } from "@/components/ui/input";
import { readState } from "@/lib/data";
import { formatCAD } from "@/lib/domain/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Cakes, cupcakes & catering", description: "Order celebration cakes and cupcakes online in Calgary, or request a custom quote." };

// Collections + search pattern from vercel/commerce app/search (MIT): filters live in the
// URL (?category=&q=) and are applied on the server.
export default async function MenuPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const { category, q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase().slice(0, 60);
  const { products, categories } = await readState((s) => ({
    products: s.products.filter((p) => p.published),
    categories: s.categories.filter((c) => c.published).sort((a, b) => a.position - b.position),
  }));
  const standard = categories.filter((c) => c.service === "standard");
  const activeCat = standard.find((c) => c.slug === category);
  const matches = (p: (typeof products)[number]) => !query || `${p.name} ${p.summary} ${p.flavours.join(" ")}`.toLowerCase().includes(query);
  const fixed = products.filter((p) => p.pricing === "fixed" && (!activeCat || p.category === activeCat.slug) && matches(p));
  const quoted = products.filter((p) => p.pricing === "quote" && !activeCat && matches(p));
  const serviceOf = (slug: string) => categories.find((c) => c.slug === slug)?.service;
  const href = (cat?: string) => {
    const sp = new URLSearchParams();
    if (cat) sp.set("category", cat);
    if (query) sp.set("q", query);
    const s = sp.toString();
    return s ? `/menu?${s}` : "/menu";
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <p className="eyebrow">The menu</p>
      <h1 className="mt-2 font-display text-5xl md:text-6xl">{activeCat?.name ?? "Cakes & cupcakes"}</h1>
      <p className="mt-4 max-w-xl text-muted-foreground">{activeCat?.description || "Order online with a deposit. Everything is baked for your date. Please allow the notice shown on each item."}</p>

      <div className="mt-8 flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Categories" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href={href()} aria-current={!activeCat ? "page" : undefined} className={cn("pb-1", !activeCat ? "border-b-2 border-rose font-semibold" : "text-muted-foreground hover:text-ink")}>All</Link>
          {standard.map((c) => (
            <Link key={c.id} href={href(c.slug)} aria-current={activeCat?.id === c.id ? "page" : undefined} className={cn("pb-1", activeCat?.id === c.id ? "border-b-2 border-rose font-semibold" : "text-muted-foreground hover:text-ink")}>{c.name}</Link>
          ))}
        </nav>
        <form action="/menu" role="search" className="md:w-72">
          {activeCat && <input type="hidden" name="category" value={activeCat.slug} />}
          <label htmlFor="q" className="sr-only">Search the menu</label>
          <Input id="q" name="q" defaultValue={query} placeholder="Search flavours, cakes…" className="bg-card" />
        </form>
      </div>

      {fixed.length === 0 && quoted.length === 0 && <p className="mt-10 text-muted-foreground">Nothing matches “{query}”. Try another word, or <Link className="underline" href="/custom">request a custom design</Link>.</p>}

      <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {fixed.map((p) => (
          <li key={p.id}>
            <Link href={`/menu/${p.slug}`} className="group block">
              <ProductImage image={p.images[0]} tone={p.placeholderTone} label={p.name} tiers={p.category === "cupcakes" ? 1 : 3} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="aspect-[4/5]" />
              <div className="mt-3 flex items-baseline justify-between gap-3">
                <h2 className="font-display text-2xl transition-colors group-hover:text-rose">{p.name}</h2>
                <span className="whitespace-nowrap text-sm">from {formatCAD(Math.min(...p.variants.map((v) => v.priceCents)))}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{p.summary}</p>
              <p className="mt-2 text-xs text-muted-foreground">{p.leadTimeDays ?? 3} days&apos; notice</p>
            </Link>
          </li>
        ))}
      </ul>

      {quoted.length > 0 && (
        <>
          <h2 className="mt-20 font-display text-4xl">By quote</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {quoted.map((p) => (
              <li key={p.id} className="grid gap-4 py-6 sm:grid-cols-[7rem_1fr_auto] sm:items-center">
                <ProductImage image={p.images[0]} tone={p.placeholderTone} label={p.name} tiers={2} sizes="112px" className="aspect-square w-28" />
                <div>
                  <h3 className="font-display text-2xl">{p.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{p.summary}</p>
                </div>
                <Link href={`/custom${serviceOf(p.category) === "catering" ? "?type=catering" : ""}`} className="text-sm font-semibold text-rose underline underline-offset-4">Request a quote</Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
