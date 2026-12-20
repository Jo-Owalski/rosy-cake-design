import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { locales, localeTag, ogLocale } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import "../globals.css";

const display = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap" });
const sans = Figtree({ variable: "--font-figtree", subsets: ["latin"], display: "swap" });

const defaultUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : (process.env.APP_URL ?? "http://localhost:3000");

// Sub-path i18n from the Next.js internationalization guide: every page lives under /[lang].
export async function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return {
    metadataBase: new URL(defaultUrl),
    title: { default: t.meta.title, template: "%s · Rosy Cake Design" },
    description: t.meta.description,
    icons: { icon: "/brand/logo.svg" },
    openGraph: { type: "website", siteName: "Rosy Cake Design", locale: ogLocale[locale], alternateLocale: locales.filter((l) => l !== locale).map((l) => ogLocale[l]) },
  };
}

export const viewport: Viewport = { themeColor: "#F7F0EC" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={localeTag[locale]} className={`${display.variable} ${sans.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
