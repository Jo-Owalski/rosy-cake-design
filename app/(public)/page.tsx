import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { PlaceholderArt } from "@/components/placeholder-art";
import { Button } from "@/components/ui/button";
import { readState } from "@/lib/data";
import { formatCAD } from "@/lib/domain/money";

export default async function HomePage() {
  const { settings, featured, categories } = await readState((s) => ({
    settings: s.settings,
    featured: s.products.filter((p) => p.published && p.featured),
    categories: s.categories.filter((c) => c.published).sort((a, b) => a.position - b.position),
  }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Bakery",
    name: settings.brand.name,
    address: { "@type": "PostalAddress", addressLocality: "Calgary", addressRegion: "AB", addressCountry: "CA" },
    areaServed: "Calgary",
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {/* Hero: editorial split, logo shown at its natural proportions (never stretched). */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.1fr_0.9fr] md:pt-16">
        <div>
          <p className="eyebrow rise">{settings.hero.eyebrow}</p>
          <h1 className="rise rise-2 mt-4 font-display text-[2.8rem] leading-[1.02] sm:text-6xl md:text-7xl">{settings.hero.title}</h1>
          <p className="rise rise-3 mt-6 max-w-md text-lg text-muted-foreground">{settings.hero.body}</p>
          <div className="rise rise-3 mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full"><Link href="/menu">Browse cakes</Link></Button>
            <Button asChild size="lg" variant="outline" className="rounded-full border-ink/30 bg-transparent"><Link href="/custom">Request a custom design</Link></Button>
          </div>
        </div>
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt={`${settings.brand.name} logo`} width={520} height={520} className="mx-auto aspect-square w-full max-w-[420px] bg-ivory object-contain p-6 shadow-[0_30px_60px_-30px_rgba(90,47,52,0.35)]" />
          <span className="absolute -bottom-4 left-6 bg-sage px-4 py-2 text-sm text-ivory">Baked to order in Calgary</span>
        </div>
      </section>

      {/* Category index: a typographic list rather than another grid of cards. */}
      <nav aria-label="Shop by category" className="border-y border-line bg-ivory">
        <ul className="mx-auto flex max-w-6xl flex-wrap divide-x divide-line px-5">
          {categories.map((c) => (
            <li key={c.id} className="flex-1 basis-1/2 md:basis-0">
              <Link href={c.service === "standard" ? `/menu?category=${c.slug}` : `/custom${c.service === "catering" ? "?type=catering" : ""}`} className="group block px-4 py-6 transition-colors hover:bg-shell/60">
                <span className="font-display text-2xl group-hover:text-rose">{c.name}</span>
                <span className="mt-1 block text-xs uppercase tracking-[0.18em] text-muted-foreground">{c.service === "standard" ? "Order online" : "By quote"}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="py-16" aria-labelledby="featured">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Order online</p>
              <h2 id="featured" className="mt-2 font-display text-4xl md:text-5xl">Favourites, ready to order</h2>
            </div>
            <Link href="/menu" className="hidden text-sm underline underline-offset-4 sm:inline">See everything</Link>
          </div>
          <div className="mt-10 grid gap-8 md:grid-cols-12">
            {featured.map((p, i) => (
              <Link key={p.id} href={`/menu/${p.slug}`} className={`group block ${i === 0 ? "md:col-span-6 md:row-span-2" : "md:col-span-6 lg:col-span-3"}`}>
                <ProductImage image={p.images[0]} tone={p.placeholderTone} label={p.name} sizes="(min-width: 768px) 50vw, 100vw" priority={i === 0} className={i === 0 ? "aspect-[4/5] md:aspect-auto md:h-[520px]" : "aspect-[4/5]"} />
                <div className="mt-3 flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-2xl transition-colors group-hover:text-rose">{p.name}</h3>
                  <span className="whitespace-nowrap text-sm text-muted-foreground">from {formatCAD(Math.min(...p.variants.map((v) => v.priceCents)))}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.summary}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-2 md:items-center" aria-labelledby="custom">
        <PlaceholderArt tone="brass" label="Tiered custom cake" className="order-last aspect-[5/4] md:order-first" />
        <div>
          <p className="eyebrow">Custom & wedding</p>
          <h2 id="custom" className="mt-2 font-display text-4xl md:text-5xl">Your idea, designed with you.</h2>
          <p className="mt-5 text-muted-foreground">Describe the occasion, the date and the feeling you want. Inspiration photos help but are never required. We design an original piece for you rather than copying a picture.</p>
          <Button asChild size="lg" className="mt-7 rounded-full"><Link href="/custom">Start a request</Link></Button>
        </div>
      </section>

      <section className="bg-sage text-ivory" aria-labelledby="catering">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="eyebrow !text-shell">Catering</p>
            <h2 id="catering" className="mt-2 font-display text-4xl md:text-5xl">Dessert tables for events of every size.</h2>
            <p className="mt-4 max-w-xl text-ivory/85">Office celebrations, showers, weddings. Tell us your guest count and we&apos;ll put together a quote.</p>
          </div>
          <Button asChild size="lg" variant="secondary" className="rounded-full bg-ivory text-ink hover:bg-bone"><Link href="/custom?type=catering">Plan catering</Link></Button>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20" aria-labelledby="process">
        <p className="eyebrow">How it works</p>
        <h2 id="process" className="mt-2 font-display text-4xl md:text-5xl">Simple from first message to pickup.</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-4">
          {[
            ["Choose or describe", "Pick a cake online, or tell us what you have in mind."],
            ["Confirm the date", "A deposit holds your date. Custom work starts with a quote."],
            ["We bake", "Everything is made to order for your day."],
            ["Pickup or delivery", "Collect from the studio or have it delivered in Calgary."],
          ].map(([title, body], i) => (
            <li key={title} className="border-t border-ink/20 pt-4">
              <span className="font-display text-5xl text-rose">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-2 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-shell/60" aria-labelledby="contact">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-2">
          <div>
            <p className="eyebrow">Questions?</p>
            <h2 id="contact" className="mt-2 font-display text-4xl">Talk to us.</h2>
            <p className="mt-4 text-muted-foreground">Email or message us on WhatsApp. For allergies, please contact us before ordering. Our kitchen handles common allergens.</p>
          </div>
          <dl className="grid gap-4 self-center text-sm">
            <div><dt className="font-semibold">Email</dt><dd><a className="underline underline-offset-4" href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a></dd></div>
            <div><dt className="font-semibold">Phone / WhatsApp</dt><dd>{settings.contactPhone}</dd></div>
            <div><dt className="font-semibold">Service area</dt><dd>{settings.serviceArea}</dd></div>
          </dl>
        </div>
      </section>
    </>
  );
}
