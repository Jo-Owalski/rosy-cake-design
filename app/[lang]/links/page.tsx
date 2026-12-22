import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { WhatsAppLogo } from "@/components/brand/whatsapp-logo";
import { brandCss, readState } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import { localizeSettings } from "@/lib/i18n/content";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { withLocale } from "@/lib/i18n/config";
import { whatsappLink } from "@/lib/domain/phone";
import { socialLinkList } from "@/lib/domain/social";
import { SocialIcon } from "@/components/layout/social-icons";
import { siteOpen } from "@/lib/config/env";
import { cn } from "@/lib/utils";
import { storeFor } from "@/lib/db/repos";
import { bookOnSale, theBook } from "@/lib/services/digital";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  // A navigation page for social bios: followed, but kept out of search results.
  return { ...pageMetadata(locale, "/links", t.links.title, t.links.description), robots: { index: false, follow: true } };
}

type Item = { href: string; label: string; hint?: string; tone: string; external?: boolean; icon?: React.ReactNode };

/**
 * Link-in-bio page (the one link for TikTok, Instagram, Facebook bios): big, thumb-friendly
 * buttons on a single screen, without the site header, so it loads fast on mobile data.
 */
export default function LinksPage() {
  return (
    <Suspense fallback={<main className="flex-1 bg-bone" aria-busy="true" />}>
      <LinksContent />
    </Suspense>
  );
}

async function LinksContent() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const s = await readState((st) => localizeSettings(st.settings, locale));
  const bookForSale = (await storeFor({ digital: true })).read((st) => bookOnSale(theBook(st)));
  const social = socialLinkList(s.social);
  const items: Item[] = [
    { href: withLocale(locale, "/menu"), label: t.links.order, hint: t.nav.cakesHint, tone: "bg-candy-pink" },
    { href: withLocale(locale, "/custom"), label: t.nav.custom, hint: t.nav.customHint, tone: "bg-candy-lavender" },
    ...(s.whatsappBusinessE164 ? [{ href: whatsappLink(s.whatsappBusinessE164), label: t.common.whatsappUs, tone: "bg-candy-mint", external: true, icon: <WhatsAppLogo className="size-6" /> }] : []),
    { href: withLocale(locale, "/recipes"), label: t.nav.recipes, hint: t.nav.recipesHint, tone: "bg-white" },
    ...(bookForSale ? [{ href: withLocale(locale, "/book"), label: t.book.title, hint: t.book.description, tone: "bg-candy-lavender" }] : []),
    { href: withLocale(locale, "/track"), label: t.nav.track, hint: t.nav.trackHint, tone: "bg-candy-lemon" },
    ...social.map((l) => ({ href: l.url, label: l.label, tone: "bg-white", external: true, icon: <SocialIcon network={l.network} /> })),
  ];
  return (
    <>
      <style>{brandCss(s.brand.colors)}</style>
      {!siteOpen() && (
        <div role="note" className="bg-rose px-4 py-2 text-center text-sm text-white">
          <strong className="font-semibold">{t.common.openingSoon}</strong> — {t.common.openingSoonBanner}
        </div>
      )}
      <main id="main" className="flex-1 bg-bone">
        <div className="mx-auto flex max-w-md flex-col items-center px-5 pb-12 pt-10 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt={t.home.logoAlt.replace("{name}", s.brand.name)} width={112} height={112} className="size-28" />
          <h1 className="mt-4 font-display text-3xl">{s.brand.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{s.brand.tagline}</p>
          <ul className="mt-8 grid w-full gap-3">
            {items.map((i) => (
              <li key={i.href}>
                <a
                  href={i.href}
                  {...(i.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className={cn("flex min-h-14 items-center gap-3 rounded-2xl border border-line px-5 py-3 text-left text-ink shadow-sm transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose", i.tone)}
                >
                  {i.icon && <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/70 text-rose-deep">{i.icon}</span>}
                  <span className="grid flex-1">
                    <span className="font-display text-lg leading-tight">{i.label}</span>
                    {i.hint && <span className="text-xs text-muted-foreground">{i.hint}</span>}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-rose-deep" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
          <Link href={withLocale(locale, "/")} className="mt-8 text-sm font-medium text-rose underline underline-offset-4">{t.links.website}</Link>
          <p className="mt-2 text-xs text-muted-foreground">
            <Link href={withLocale("en", "/links")} hrefLang="en" className={cn("px-1", locale === "en" && "font-semibold")}>English</Link>·
            <Link href={withLocale("fr", "/links")} hrefLang="fr" className={cn("px-1", locale === "fr" && "font-semibold")}>Français</Link>
          </p>
        </div>
      </main>
    </>
  );
}
