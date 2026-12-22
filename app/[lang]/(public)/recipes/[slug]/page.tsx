import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { storeFor } from "@/lib/db/repos";
import { absolute, pageOpenGraph, recipeJsonLd } from "@/lib/seo";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { localeTag, withLocale } from "@/lib/i18n/config";
import { recipePage } from "@/lib/services/recipes";
import { fmt } from "@/lib/i18n/format";

async function load(slug: string) {
  const locale = await getLocale();
  return { locale, page: (await storeFor({ recipes: true })).read((s) => ({ found: recipePage(s, locale, slug), brand: s.settings.brand.name })) };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { locale, page } = await load(slug);
  if (!page.found) return {};
  const { recipe: r, other } = page.found;
  const path = `/recipes/${r.slug}`;
  return {
    title: r.title,
    ...(r.summary ? { description: r.summary } : {}),
    // Each language is its own post: hreflang only when the other version exists and is published.
    alternates: { canonical: withLocale(locale, path), languages: { [localeTag[locale]]: withLocale(locale, path), ...(other ? { [localeTag[other.locale]]: withLocale(other.locale, `/recipes/${other.slug}`) } : {}) } },
    openGraph: pageOpenGraph(locale, path, r.title, r.summary || undefined, r.coverPath ? [{ url: r.coverPath, alt: r.coverAlt || r.title }] : undefined),
  };
}

export default async function RecipePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { locale, page } = await load(slug);
  if (!page.found) notFound();
  const t = await getDictionary(locale);
  const { recipe: r, other } = page.found;
  const ld = recipeJsonLd(r, page.brand, absolute(withLocale(locale, `/recipes/${r.slug}`)));
  const facts = [
    r.prepMinutes != null && fmt(t.recipes.prep, { minutes: r.prepMinutes }),
    r.cookMinutes != null && fmt(t.recipes.cook, { minutes: r.cookMinutes }),
    r.servings && fmt(t.recipes.serves, { servings: r.servings }),
  ].filter(Boolean) as string[];
  return (
    <article className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <Link href={withLocale(locale, "/recipes")} className="text-sm text-rose underline underline-offset-4">← {t.recipes.all}</Link>
      <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">{r.title}</h1>
      {r.summary && <p className="mt-3 text-lg text-muted-foreground">{r.summary}</p>}
      {facts.length > 0 && <ul className="mt-4 flex flex-wrap gap-2 text-sm">{facts.map((f) => <li key={f} className="rounded-full bg-candy-pink px-3 py-1">{f}</li>)}</ul>}
      {other && <p className="mt-3 text-sm"><Link href={withLocale(other.locale, `/recipes/${other.slug}`)} hrefLang={other.locale} className="text-rose underline underline-offset-4">{t.recipes.otherLanguage}</Link></p>}
      {r.coverPath && (
        <div className="relative mt-6 aspect-[4/3] overflow-hidden rounded-[2rem] bg-shell">
          <Image src={r.coverPath} alt={r.coverAlt || r.title} fill priority sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
        </div>
      )}
      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <section aria-labelledby="ing">
          <h2 id="ing" className="font-display text-2xl">{t.recipes.ingredients}</h2>
          <ul className="mt-3 space-y-2">{r.ingredients.map((x, i) => <li key={i} className="flex gap-2"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-rose" />{x}</li>)}</ul>
        </section>
        <section aria-labelledby="steps">
          <h2 id="steps" className="font-display text-2xl">{t.recipes.steps}</h2>
          <ol className="mt-3 space-y-4">{r.steps.map((x, i) => <li key={i} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-rose text-sm font-semibold text-white">{i + 1}</span><p className="pt-0.5">{x}</p></li>)}</ol>
        </section>
      </div>
      {r.tips && (
        <section className="mt-8 rounded-2xl bg-candy-lemon p-5" aria-labelledby="tips">
          <h2 id="tips" className="font-display text-xl">{t.recipes.tips}</h2>
          <p className="mt-2 whitespace-pre-line">{r.tips}</p>
        </section>
      )}
      {r.videoUrl && <p className="mt-6"><a href={r.videoUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-rose underline underline-offset-4">{t.recipes.video}</a></p>}
      {r.tags.length > 0 && <ul className="mt-6 flex flex-wrap gap-2 text-xs text-muted-foreground">{r.tags.map((x) => <li key={x} className="rounded-full border border-line px-2.5 py-1">#{x}</li>)}</ul>}
    </article>
  );
}
