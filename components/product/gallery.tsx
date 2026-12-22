"use client";

// Started from vercel/commerce components/product/gallery.tsx (MIT); now a swipeable strip
// (CSS scroll-snap, no library) with dots, thumbnails on larger screens and a full-screen view.
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { PlaceholderArt } from "@/components/placeholder-art";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Img = { src: string; alt: string };
type GalleryText = { photos: string; showPhoto: string; enlarge: string; close: string; previous: string; next: string; photoOf: string };

/** Which slide is centred in a horizontal scroll-snap strip. Exported for tests. */
export function slideIndex(scrollLeft: number, width: number, count: number) {
  if (width <= 0 || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / width)));
}

function useSnapIndex(count: number) {
  const ref = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el) setIndex(slideIndex(el.scrollLeft, el.clientWidth, count));
  }, [count]);
  const go = useCallback((i: number, smooth = true) => {
    const el = ref.current;
    if (!el) return;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, []);
  return { ref, index, onScroll, go };
}

export function Gallery({ images, tone, label, tiers, t }: { images: Img[]; tone: "rose" | "sage" | "chocolate" | "brass"; label: string; tiers?: 1 | 2 | 3; t: GalleryText }) {
  const { ref: stripRef, index: current, onScroll, go } = useSnapIndex(images.length);
  const [zoomAt, setZoomAt] = useState<number | null>(null);
  if (images.length === 0) return <PlaceholderArt tone={tone} label={label} tiers={tiers} className="aspect-[4/5] rounded-[2rem]" />;
  const many = images.length > 1;
  return (
    <div>
      <div className="relative">
        <ul
          ref={stripRef}
          onScroll={onScroll}
          aria-label={t.photos}
          className="flex aspect-[4/5] snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[2rem] bg-shell [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((img, i) => (
            <li key={img.src} className="relative h-full w-full shrink-0 snap-center" aria-label={t.photoOf.replace("{n}", String(i + 1)).replace("{total}", String(images.length))}>
              <button type="button" onClick={() => setZoomAt(i)} className="relative block size-full cursor-zoom-in" aria-label={`${t.enlarge}: ${img.alt}`}>
                <Image src={img.src} alt={img.alt} fill priority={i === 0} loading={i === 0 ? undefined : "lazy"} sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
        <span aria-hidden className="pointer-events-none absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/80 text-ink"><Expand className="size-4" /></span>
        {many && (
          <>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-hidden>
              {images.map((img, i) => <span key={img.src} className={cn("h-2 rounded-full bg-white/90 shadow transition-all", i === current ? "w-5 bg-rose" : "w-2")} />)}
            </div>
            <button type="button" onClick={() => go(Math.max(0, current - 1))} disabled={current === 0} aria-label={t.previous} className="absolute left-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow disabled:opacity-0 md:grid"><ChevronLeft className="size-5" /></button>
            <button type="button" onClick={() => go(Math.min(images.length - 1, current + 1))} disabled={current === images.length - 1} aria-label={t.next} className="absolute right-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow disabled:opacity-0 md:grid"><ChevronRight className="size-5" /></button>
          </>
        )}
      </div>
      {many && (
        <ul className="mt-3 hidden gap-2 sm:flex" aria-label={t.photos}>
          {images.map((img, i) => (
            <li key={img.src}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={t.showPhoto.replace("{n}", String(i + 1))}
                aria-current={i === current}
                className={cn("relative block size-16 overflow-hidden rounded-xl border-2", i === current ? "border-rose" : "border-transparent opacity-70 hover:opacity-100")}
              >
                <Image src={img.src} alt="" fill sizes="64px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Lightbox images={images} start={zoomAt} onClose={(i) => { setZoomAt(null); if (i !== null) go(i, false); }} t={t} />
    </div>
  );
}

/** Full-screen photos: swipe between them, pinch-zoom is left to the browser (touch-action). */
function Lightbox({ images, start, onClose, t }: { images: Img[]; start: number | null; onClose: (last: number | null) => void; t: GalleryText }) {
  const { go, ref, index: current, onScroll } = useSnapIndex(images.length);
  useEffect(() => {
    if (start === null) return;
    // Wait for the dialog to lay out before jumping to the tapped photo.
    const id = requestAnimationFrame(() => go(start, false));
    return () => cancelAnimationFrame(id);
  }, [start, go]);
  return (
    <Dialog open={start !== null} onOpenChange={(open) => !open && onClose(current)}>
      <DialogContent showCloseButton={false} className="h-dvh max-w-none rounded-none border-0 bg-ink/95 p-0 text-bone sm:max-w-none" onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(Math.min(images.length - 1, current + 1));
        if (e.key === "ArrowLeft") go(Math.max(0, current - 1));
      }}>
        <DialogTitle className="sr-only">{t.photos}</DialogTitle>
        <DialogDescription className="sr-only">{t.photoOf.replace("{n}", String(current + 1)).replace("{total}", String(images.length))}</DialogDescription>
        <ul ref={ref} onScroll={onScroll} className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((img) => (
            <li key={img.src} className="relative h-full w-full shrink-0 snap-center touch-pinch-zoom">
              <Image src={img.src} alt={img.alt} fill sizes="100vw" className="object-contain" />
            </li>
          ))}
        </ul>
        <DialogClose className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-white/15 text-bone hover:bg-white/25" aria-label={t.close}><X className="size-6" /></DialogClose>
        {images.length > 1 && <p className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm">{current + 1} / {images.length}</p>}
      </DialogContent>
    </Dialog>
  );
}
