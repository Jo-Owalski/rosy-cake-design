import { Suspense } from "react";
import { CartProvider } from "@/components/cart/cart-context";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { brandCss, readState } from "@/lib/data";
import { loadCart } from "@/lib/cart-server";

async function BrandAndBanner() {
  const s = await readState((st) => st.settings);
  return (
    <>
      <style>{brandCss(s.brand.colors)}</style>
      {s.isDemoData && (
        <div role="note" className="bg-ink px-4 py-2 text-center text-xs tracking-wide text-bone">
          <strong className="font-semibold">DEMO</strong> — fictional products, prices and orders. No real payments or messages are sent.
        </div>
      )}
    </>
  );
}

async function Footer() {
  const s = await readState((st) => st.settings);
  return <SiteFooter s={s} />;
}

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const cartPromise = loadCart();
  return (
    <CartProvider cartPromise={cartPromise}>
      <Suspense fallback={<div className="h-8 bg-ink" />}>
        <BrandAndBanner />
      </Suspense>
      <SiteHeader />
      <main id="main" className="flex-1">
        <Suspense fallback={<div className="mx-auto min-h-[60vh] max-w-6xl px-5 py-12" aria-busy="true" />}>{children}</Suspense>
      </main>
      <Suspense fallback={<div className="h-64 bg-chocolate" />}>
        <Footer />
      </Suspense>
    </CartProvider>
  );
}
