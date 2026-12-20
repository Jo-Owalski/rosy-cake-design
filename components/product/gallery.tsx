"use client";

// Adapted from vercel/commerce components/product/gallery.tsx (MIT): the selected image
// lives in the URL (?image=n) so it is shareable and works without client state.
import Image from "next/image";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { PlaceholderArt } from "@/components/placeholder-art";
import { cn } from "@/lib/utils";

type Img = { src: string; alt: string };

export function Gallery({ images, tone, label, tiers, t }: { images: Img[]; tone: "rose" | "sage" | "chocolate" | "brass"; label: string; tiers?: 1 | 2 | 3; t: { photos: string; showPhoto: string } }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  if (images.length === 0) return <PlaceholderArt tone={tone} label={label} tiers={tiers} className="aspect-[4/5] rounded-[2rem]" />;
  const index = Math.min(Math.max(Number(params.get("image") ?? 0) || 0, 0), images.length - 1);
  const go = (i: number) => {
    const next = new URLSearchParams(params.toString());
    next.set("image", String(i));
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return (
    <div>
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-shell">
        <Image src={images[index].src} alt={images[index].alt} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2" aria-label={t.photos}>
          {images.map((img, i) => (
            <li key={img.src}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={t.showPhoto.replace("{n}", String(i + 1))}
                aria-current={i === index}
                className={cn("relative block size-16 overflow-hidden rounded-xl border-2", i === index ? "border-rose" : "border-transparent opacity-70 hover:opacity-100")}
              >
                <Image src={img.src} alt="" fill sizes="64px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
