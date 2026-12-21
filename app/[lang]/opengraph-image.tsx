import { ImageResponse } from "next/og";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";
import { siteUrl } from "@/lib/seo";

// Link preview image (Facebook, WhatsApp, LinkedIn, X), generated with next/og: brand name,
// the page language's tagline and the bonbon colours. No photo or claim is added.
export const alt = "Rosy Cake Design";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const locale: Locale = hasLocale(lang) ? lang : "en";
  const t = locale === "fr" ? fr : en;
  const host = new URL(siteUrl()).host;
  const domain = /localhost|127\.0\.0\.1/.test(host) ? "" : `${host} · `;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "linear-gradient(135deg, #FFF7FB 0%, #FFE3EF 55%, #FFD3E6 100%)", color: "#3B1A2A" }}>
        <div style={{ display: "flex", width: 140, height: 14, borderRadius: 7, background: "#E8467C", marginBottom: 40 }} />
        <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -2 }}>Rosy Cake Design</div>
        <div style={{ fontSize: 42, marginTop: 24, maxWidth: 980, lineHeight: 1.25 }}>{t.meta.description}</div>
        <div style={{ fontSize: 30, marginTop: 48, color: "#BB2258" }}>{`${domain}Calgary`}</div>
      </div>
    ),
    size,
  );
}
