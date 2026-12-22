import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { locales, localeTag, ogLocale } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/seo";
import { siteOpen } from "@/lib/config/env";
import { ServiceWorkerRegister } from "@/components/sw-register";
import "../globals.css";

const display = Fredoka({ variable: "--font-cormorant", subsets: ["latin"], weight: ["500", "600"], display: "swap" });
const sans = Nunito({ variable: "--font-figtree", subsets: ["latin"], weight: ["400", "600", "700"], display: "swap" });


// Sub-path i18n from the Next.js internationalization guide: every page lives under /[lang].
export async function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return {
    // Production: APP_URL=https://rosycake.com (canonical links, sitemap, previews); localhost in development.
    metadataBase: new URL(siteUrl()),
    title: { default: t.meta.title, template: "%s · Rosy Cake Design" },
    description: t.meta.description,
    icons: { icon: "/brand/logo.svg", apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "Rosy Cake", statusBarStyle: "default" },
    openGraph: { type: "website", siteName: "Rosy Cake Design", locale: ogLocale[locale], alternateLocale: locales.filter((l) => l !== locale).map((l) => ogLocale[l]) },
    twitter: { card: "summary_large_image" },
    ...(siteOpen() ? {} : { robots: { index: false, follow: false } }),
    manifest: "/manifest.webmanifest",
  };
}

export const viewport: Viewport = { themeColor: "#FFF7FB" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={localeTag[locale]} className={`${display.variable} ${sans.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        {children}
        <Toaster position="top-center" richColors />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
