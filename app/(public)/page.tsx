import Link from "next/link";
import { PlaceholderArt } from "@/components/PlaceholderArt";
import { readState } from "@/lib/data";
import { formatCAD } from "@/lib/domain/money";

export default async function HomePage() {
  const { settings, featured } = await readState((s) => ({ settings: s.settings, featured: s.products.filter((p) => p.published && p.featured) }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Bakery",
    name: settings.brand.name,
    address: { "@type": "PostalAddress", addressLocality: "Calgary", addressRegion: "AB", addressCountry: "CA" },
    areaServed: "Calgary",
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.1fr_0.9fr] md:pt-16">
        <div>
          <p className="eyebrow rise">{settings.hero.eyebrow}</p>
          <h1 className="rise rise-2 mt-4 font-display text-[2.8rem] leading-[1.02] sm:text-6xl md:text-7xl">{settings.hero.title}</h1>
          <p className="rise rise-3 mt-6 max-w-md text-lg text-muted">{settings.hero.body}</p>
          <div className="rise rise-3 mt-8 flex flex-wrap gap-3">
            <Link href="/menu" className="btn btn-primary">Browse cakes</Link>
            <Link href="/custom" className="btn btn-ghost">Request a custom design</Link>
          </div>
        </div>
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt={`${settings.brand.name} logo`} width={520} height={520} className="mx-auto w-full max-w-[420px] rounded-[2rem] bg-ivory p-6 shadow-[0_30px_60px_-30px_rgba(90,47,52,0.35)]" />
          <span className="absolute -bottom-4 left-6 rounded-full bg-sage px-4 py-2 text-sm text-ivory">Baked to order in Calgary</span>
        </div>
      </section>

      {/* Featured */}
      <section className="bg-ivory py-16" aria-labelledby="featured">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Order online</p>
              <h2 id="featured" className="mt-2 font-display text-4xl md:text-5xl">Favourites, ready to order</h2>
            </div>
            <Link href="/menu" className="hidden sm:inline text-sm underline underline-offset-4">See everything</Link>
          </div>
          <div className="mt-10 grid gap-8 md:grid-cols-12">
            {featured.map((p, i) => (
              <Link key={p.id} href={`/menu/${p.slug}`} className={`group block ${i === 0 ? "md:col-span-6 md:row-span-2" : "md:col-span-6 lg:col-span-3"}`}>
                <PlaceholderArt tone={p.placeholderTone} label={p.name} className={`rounded-2xl ${i === 0 ? "aspect-[4/5] md:aspect-auto md:h-[520px]" : "aspect-[4/5]"}`} />
                <div className="mt-3 flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-2xl group-hover:text-rose transition-colors">{p.name}</h3>
                  <span className="text-sm text-muted whitespace-nowrap">from {formatCAD(Math.min(...p.variants.map((v) => v.priceCents)))}</span>
                </div>
                <p className="mt-1 text-sm text-muted">{p.summary}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Custom */}
      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-2 md:items-center" aria-labelledby="custom">
        <PlaceholderArt tone="brass" label="Tiered custom cake" className="aspect-[5/4] rounded-[2rem] order-last md:order-first" />
        <div>
          <p className="eyebrow">Custom & wedding</p>
          <h2 id="custom" className="mt-2 font-display text-4xl md:text-5xl">Your idea, designed with you.</h2>
          <p className="mt-5 text-muted">
            Describe the occasion, the date and the feeling you want. Inspiration photos help but are never required — we design an original piece for you rather than copying a picture.
          </p>
          <Link href="/custom" className="btn btn-primary mt-7">Start a request</Link>
        </div>
      </section>

      {/* Catering */}
      <section className="bg-sage text-ivory" aria-labelledby="catering">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="eyebrow !text-shell">Catering</p>
            <h2 id="catering" className="mt-2 font-display text-4xl md:text-5xl">Dessert tables for events of every size.</h2>
            <p className="mt-4 max-w-xl text-ivory/85">Office celebrations, showers, weddings. Tell us your guest count and we&apos;ll put together a quote.</p>
          </div>
          <Link href="/custom?type=catering" className="btn btn-light">Plan catering</Link>
        </div>
      </section>

      {/* Process */}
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
              <p className="mt-1 text-sm text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Contact */}
      <section className="bg-shell/60" aria-labelledby="contact">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-2">
          <div>
            <p className="eyebrow">Questions?</p>
            <h2 id="contact" className="mt-2 font-display text-4xl">Talk to us.</h2>
            <p className="mt-4 text-muted">Email or message us on WhatsApp. For allergies, please contact us before ordering — our kitchen handles common allergens.</p>
          </div>
          <dl className="grid gap-4 text-sm self-center">
            <div><dt className="font-semibold">Email</dt><dd><a className="underline underline-offset-4" href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a></dd></div>
            <div><dt className="font-semibold">Phone / WhatsApp</dt><dd>{settings.contactPhone}</dd></div>
            <div><dt className="font-semibold">Service area</dt><dd>{settings.serviceArea}</dd></div>
          </dl>
        </div>
      </section>
    </>
  );
}
