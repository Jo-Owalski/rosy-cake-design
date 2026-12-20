import Image from "next/image";
import { PlaceholderArt } from "./placeholder-art";

/** Real photo via next/image when supplied, otherwise a clearly labelled illustration. */
export function ProductImage({ image, tone, label, className = "", sizes, priority, tiers }: {
  image: { src: string; alt: string } | null | undefined;
  tone: "rose" | "sage" | "chocolate" | "brass";
  label: string;
  className?: string;
  sizes: string;
  priority?: boolean;
  tiers?: 1 | 2 | 3;
}) {
  if (image)
    return (
      <div className={`relative overflow-hidden bg-shell ${className}`}>
        <Image src={image.src} alt={image.alt} fill sizes={sizes} priority={priority} className="object-cover transition duration-500 hover:scale-[1.03]" />
      </div>
    );
  return <PlaceholderArt tone={tone} label={label} tiers={tiers} className={className} />;
}
