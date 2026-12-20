import Link from "next/link";
import type { Metadata } from "next";
import { PlaceholderArt } from "@/components/PlaceholderArt";
import { readState } from "@/lib/data";
import { formatCAD } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Cakes, cupcakes & catering", description: "Order celebration cakes and cupcakes online in Calgary, or request a custom quote." };

export default async function MenuPage() {
  const products = await readState((s) => s.products.filter((p) => p.published));
  const fixed = products.filter((p) => p.pricing === "fixed");
  const quoted = products.filter((p) => p.pricing === "quote");
  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <p className="eyebrow">The menu</p>
      <h1 className="mt-2 font-display text-5xl md:text-6xl">Cakes & cupcakes</h1>
      <p className="mt-4 max-w-xl text-muted">Order online with a deposit. Everything is baked for your date — please allow the notice shown on each item.</p>
      <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {fixed.map((p) => (
          <li key={p.id}>
            <Link href={`/menu/${p.slug}`} className="group block">
              <PlaceholderArt tone={p.placeholderTone} label={p.name} tiers={p.category === "cupcakes" ? 1 : 3} className="aspect-[4/5] rounded-2xl" />
              <div className="mt-3 flex items-baseline justify-between gap-3">
                <h2 className="font-display text-2xl group-hover:text-rose transition-colors">{p.name}</h2>
                <span className="text-sm whitespace-nowrap">from {formatCAD(Math.min(...p.variants.map((v) => v.priceCents)))}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{p.summary}</p>
              <p className="mt-2 text-xs text-muted">{p.leadTimeDays ?? 3} days&apos; notice</p>
            </Link>
          </li>
        ))}
      </ul>
      <h2 className="mt-20 font-display text-4xl">By quote</h2>
      <ul className="mt-6 grid gap-6 md:grid-cols-2">
        {quoted.map((p) => (
          <li key={p.id} className="flex gap-5 rounded-2xl bg-ivory p-4 border border-line">
            <PlaceholderArt tone={p.placeholderTone} label={p.name} tiers={2} className="w-28 shrink-0 rounded-xl aspect-square" />
            <div>
              <h3 className="font-display text-2xl">{p.name}</h3>
              <p className="mt-1 text-sm text-muted">{p.summary}</p>
              <Link href={`/custom${p.category === "catering" ? "?type=catering" : ""}`} className="mt-3 inline-block text-sm font-semibold text-rose underline underline-offset-4">Request a quote</Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
