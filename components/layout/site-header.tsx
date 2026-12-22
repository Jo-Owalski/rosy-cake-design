import Link from "next/link";
import { Suspense } from "react";
import { Clock, Phone } from "lucide-react";
import { WhatsAppLogo } from "@/components/brand/whatsapp-logo";
import { whatsappLink } from "@/lib/domain/phone";
import { socialLinkList } from "@/lib/domain/social";
import { SocialLinksRow } from "./social-icons";
import { MobileMenu } from "./mobile-menu";
import { HeaderNav, HeaderNavFallback, HeaderShell, type NavItem } from "./header-nav";
import { LanguageSwitcher, LanguageSwitcherFallback } from "./language-switcher";
import { CartSheet } from "@/components/cart/cart-sheet";
import { Button } from "@/components/ui/button";
import { readState } from "@/lib/data";
import { localizeSettings } from "@/lib/i18n/content";
import { withLocale, type Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

export function navItems(locale: Locale, t: Dictionary): NavItem[] {
  return [
    { href: withLocale(locale, "/menu"), label: t.nav.cakes, short: t.nav.cakesShort, hint: t.nav.cakesHint, tone: "bg-candy-pink" },
    { href: withLocale(locale, "/custom"), label: t.nav.custom, short: t.nav.customShort, hint: t.nav.customHint, tone: "bg-candy-lavender" },
    { href: withLocale(locale, "/custom?type=catering"), label: t.nav.catering, short: t.nav.cateringShort, hint: t.nav.cateringHint, tone: "bg-candy-mint" },
    { href: withLocale(locale, "/recipes"), label: t.nav.recipes, short: t.nav.recipesShort, hint: t.nav.recipesHint, tone: "bg-candy-pink" },
    { href: withLocale(locale, "/track"), label: t.nav.track, short: t.nav.trackShort, hint: t.nav.trackHint, tone: "bg-candy-lemon" },
  ];
}

/** Phone and opening hours from the owner's settings, shown at the bottom of the mobile menu. */
async function MenuContact({ locale, t }: { locale: Locale; t: Dictionary }) {
  const s = await readState((st) => localizeSettings(st.settings, locale));
  return (
    <div className="rounded-2xl border border-line bg-ivory p-4 text-sm">
      <p className="font-display text-lg">{t.nav.contact}</p>
      <p className="mt-2 flex items-center gap-2"><Phone className="size-4 text-rose" aria-hidden /><a href={`tel:${s.contactPhone.replace(/[^+\d]/g, "")}`} className="underline">{s.contactPhone}</a></p>
      {s.whatsappBusinessE164 && (
        <p className="mt-2 flex items-center gap-2"><WhatsAppLogo className="size-4" /><a href={whatsappLink(s.whatsappBusinessE164)} target="_blank" rel="noopener noreferrer" className="underline">{t.common.whatsappUs}</a></p>
      )}
      <SocialLinksRow links={socialLinkList(s.social)} label={t.footer.follow} className="mt-3" />
      {s.openingHours.length > 0 && (
        <div className="mt-2 flex gap-2">
          <Clock className="mt-0.5 size-4 shrink-0 text-rose" aria-hidden />
          <ul>{s.openingHours.map((h) => <li key={h.day}>{h.day} · {h.hours}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

// Navbar pattern from vercel/commerce components/layout/navbar (MIT), restyled for theme v4.
export function SiteHeader({ locale, t }: { locale: Locale; t: Dictionary }) {
  const nav = navItems(locale, t);
  const toggleProps = { current: locale, label: t.common.language, otherLabel: t.common.switchToLabel };
  const cta = { href: withLocale(locale, "/menu"), label: t.nav.orderCake };
  return (
    <HeaderShell>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 lg:h-[72px] lg:gap-4 lg:px-5">
        <Link href={withLocale(locale, "/")} className="flex shrink-0 items-center gap-2.5 rounded-full" aria-label={t.nav.homeLabel}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt="" width={48} height={48} className="size-11 lg:size-12" />
          <span className="hidden whitespace-nowrap font-display text-lg leading-none xl:inline">Rosy Cake Design</span>
        </Link>
        <Suspense fallback={<HeaderNavFallback items={nav} label={t.nav.main} />}>
          <HeaderNav items={nav} label={t.nav.main} />
        </Suspense>
        <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
          <Suspense fallback={<LanguageSwitcherFallback {...toggleProps} className="hidden lg:inline-flex" />}>
            <LanguageSwitcher {...toggleProps} className="hidden lg:inline-flex" />
          </Suspense>
          <Suspense fallback={<span className="size-11" />}>
            <CartSheet locale={locale} t={t.cart} />
          </Suspense>
          <Button asChild className="hidden h-10 rounded-full px-5 lg:inline-flex"><Link href={cta.href}>{cta.label}</Link></Button>
          <MobileMenu
            items={nav}
            title={t.nav.menu}
            description={t.nav.menuDescription}
            openLabel={t.nav.openMenu}
            navLabel={t.nav.mobile}
            cta={cta}
            toggle={
              <Suspense fallback={<LanguageSwitcherFallback {...toggleProps} size="lg" />}>
                <LanguageSwitcher {...toggleProps} size="lg" />
              </Suspense>
            }
            contact={
              <Suspense fallback={null}>
                <MenuContact locale={locale} t={t} />
              </Suspense>
            }
          />
        </div>
      </div>
    </HeaderShell>
  );
}
