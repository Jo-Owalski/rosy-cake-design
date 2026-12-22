import { Suspense } from "react";
import { CartProvider } from "@/components/cart/cart-context";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { brandCss, readState } from "@/lib/data";
import { loadCart } from "@/lib/cart-server";
import { localizeSettings } from "@/lib/i18n/content";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { siteOpen } from "@/lib/config/env";
import { MobileActionBar } from "@/components/layout/mobile-action-bar";
import { whatsappLink } from "@/lib/domain/phone";
import { withLocale } from "@/lib/i18n/config";

/** Owner's brand colours (streamed; the default palette applies meanwhile, so nothing moves). */
async function Brand() {
  const s = await readState((st) => st.settings);
  return <style>{brandCss(s.brand.colors)}</style>;
}

async function Footer() {
  const locale = await getLocale();
  const [s, t] = await Promise.all([readState((st) => localizeSettings(st.settings, locale)), getDictionary(locale)]);
  return (
    <>
      {/* Demo notice at the bottom: shown late (streamed) without pushing the page content down. */}
      {s.isDemoData && (
        <div role="note" className="bg-ink px-4 py-2 text-center text-xs tracking-wide text-bone">
          <strong className="font-semibold">{t.common.demo}</strong> — {t.common.demoBanner}
        </div>
      )}
      <SiteFooter s={s} locale={locale} t={t.footer} />
      <MobileActionBar orderHref={withLocale(locale, "/menu")} orderLabel={t.nav.orderShort} whatsappHref={s.whatsappBusinessE164 ? whatsappLink(s.whatsappBusinessE164) : null} whatsappLabel="WhatsApp" label={t.nav.quickActions} />
    </>
  );
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const cartPromise = loadCart(locale);
  return (
    <CartProvider cartPromise={cartPromise}>
      <Suspense fallback={null}>
        <Brand />
      </Suspense>
      {/* Known at request time from the environment: rendered at once, so it never shifts the page. */}
      {!siteOpen() && (
        <div role="note" className="bg-rose px-4 py-2 text-center text-sm text-white">
          <strong className="font-semibold">{t.common.openingSoon}</strong> — {t.common.openingSoonBanner}
        </div>
      )}
      <SiteHeader locale={locale} t={t} />
      {/* At least one screen tall: the footer always starts below the fold, so streamed pages never pull it into view (no layout shift). */}
      <main id="main" className="min-h-[calc(100svh-4rem)] flex-1">
        <Suspense fallback={<div className="mx-auto min-h-[100svh] max-w-6xl px-5 py-12" aria-busy="true" />}>{children}</Suspense>
      </main>
      <Suspense fallback={<div className="h-64 bg-chocolate" />}>
        <Footer />
      </Suspense>
    </CartProvider>
  );
}
