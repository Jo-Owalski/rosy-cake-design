/**
 * Decorative section backgrounds (owner request 2026-12-20). Atmosphere only: these are licensed
 * stock photos (public/images/stock/CREDITS.md), never Rosy Cake Design's products, and are never
 * used as product photos. To use the owner's own photos later, replace `src` here (keep the same
 * section keys); set a section to null to fall back to the plain colour band.
 */
export type StockSection = "hero" | "process" | "catering" | "contact" | "customPage";
export type StockImage = { src: string; width: number; height: number };

export const sectionImages: Record<StockSection, StockImage | null> = {
  hero: { src: "/images/stock/sprinkles.webp", width: 1920, height: 1280 },
  process: { src: "/images/stock/baking.webp", width: 1920, height: 1280 },
  catering: { src: "/images/stock/balloons.webp", width: 1920, height: 1281 },
  contact: { src: "/images/stock/confetti.webp", width: 1920, height: 1440 },
  customPage: { src: "/images/stock/flowers.webp", width: 1920, height: 1280 },
};
