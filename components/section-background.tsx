import Image from "next/image";
import { sectionImages, type StockSection } from "@/lib/stock-images";
import { cn } from "@/lib/utils";

/**
 * Decorative photo behind a section, with a brand-colour overlay strong enough that the text on
 * top keeps WCAG AA contrast even over the darkest pixel (ratios in DESIGN.md). The parent must be
 * `relative isolate`. Hidden from assistive technology; renders nothing when the section has no image.
 */
export function SectionBackground({ section, overlay, priority = false }: { section: StockSection; overlay: string; priority?: boolean }) {
  const img = sectionImages[section];
  if (!img) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <Image src={img.src} alt="" fill sizes="100vw" priority={priority} className="object-cover" />
      <div className={cn("absolute inset-0", overlay)} />
    </div>
  );
}
