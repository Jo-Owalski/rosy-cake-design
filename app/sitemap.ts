import type { MetadataRoute } from "next";
import { readState } from "@/lib/data";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const products = await readState((s) => s.products.filter((p) => p.published && p.pricing === "fixed").map((p) => p.slug));
  return [
    ...["", "/menu", "/custom", "/custom?type=catering", "/policies"].map((p) => ({ url: `${base}${p}` })),
    ...products.map((slug) => ({ url: `${base}/menu/${slug}` })),
  ];
}
