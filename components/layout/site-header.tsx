import Link from "next/link";
import { Suspense } from "react";
import { MobileMenu } from "./mobile-menu";
import { LanguageSwitcher, LanguageSwitcherFallback } from "./language-switcher";
import { CartSheet } from "@/components/cart/cart-sheet";
import { Button } from "@/components/ui/button";
import { withLocale, type Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

export function navItems(locale: Locale, t: Dictionary) {
  return [
    { href: withLocale(locale, "/menu"), label: t.nav.cakes },
    { href: withLocale(locale, "/custom"), label: t.nav.custom },
    { href: withLocale(locale, "/custom?type=catering"), label: t.nav.catering },
    { href: withLocale(locale, "/track"), label: t.nav.track },
  ];
}

// Navbar pattern from vercel/commerce components/layout/navbar (MIT), restyled.
export function SiteHeader({ locale, t }: { locale: Locale; t: Dictionary }) {
  const nav = navItems(locale, t);
  const other: Locale = locale === "en" ? "fr" : "en";
  const switcher = { target: other, label: t.common.switchToLabel, text: t.common.switchTo };
  return (
    <header className="sticky top-0 z-30 border-b bg-bone/90 backdrop-blur supports-[backdrop-filter]:bg-bone/75">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-2.5">
        <div className="flex items-center gap-2">
          <MobileMenu items={[{ href: withLocale(locale, "/"), label: t.nav.home }, ...nav]} title={t.nav.menu} openLabel={t.nav.openMenu} navLabel={t.nav.mobile}>
            <Suspense fallback={<LanguageSwitcherFallback target={other} text={switcher.text} className="px-2 py-3 text-lg" />}>
              <LanguageSwitcher {...switcher} className="px-2 py-3 text-lg" />
            </Suspense>
          </MobileMenu>
          <Link href={withLocale(locale, "/")} className="flex items-center gap-3" aria-label={t.nav.homeLabel}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.svg" alt="" width={56} height={56} className="size-14" />
            <span className="hidden font-display text-xl uppercase tracking-[0.18em] lg:inline">Rosy Cake Design</span>
          </Link>
        </div>
        <nav aria-label={t.nav.main} className="hidden items-center gap-6 text-sm md:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="transition-colors hover:text-rose">{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Suspense fallback={<LanguageSwitcherFallback target={other} text={switcher.text} className="hidden md:inline-flex" />}>
            <LanguageSwitcher {...switcher} className="hidden md:inline-flex" />
          </Suspense>
          <Button asChild className="hidden rounded-full sm:inline-flex"><Link href={withLocale(locale, "/menu")}>{t.nav.orderCake}</Link></Button>
          <Suspense fallback={<span className="size-9" />}>
            <CartSheet locale={locale} t={t.cart} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
