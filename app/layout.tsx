import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const display = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap" });
const sans = Figtree({ variable: "--font-figtree", subsets: ["latin"], display: "swap" });

const defaultUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : (process.env.APP_URL ?? "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: { default: "Rosy Cake Design — Custom cakes in Calgary", template: "%s · Rosy Cake Design" },
  description: "Celebration cakes, cupcakes, wedding cakes and dessert catering, baked to order in Calgary.",
  icons: { icon: "/brand/logo.svg" },
  openGraph: { type: "website", siteName: "Rosy Cake Design", locale: "en_CA" },
};

export const viewport: Viewport = { themeColor: "#F7F0EC" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA" className={`${display.variable} ${sans.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
