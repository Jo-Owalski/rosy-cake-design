import type { MetadataRoute } from "next";
import { locales } from "@/lib/i18n/config";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const privatePaths = ["/admin", "/auth", "/track", "/checkout", "/pay"];
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api", ...locales.flatMap((l) => privatePaths.map((p) => `/${l}${p}`))] },
    sitemap: `${base}/sitemap.xml`,
  };
}
