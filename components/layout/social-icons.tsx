import type { SocialNetwork } from "@/lib/domain/social";
import { cn } from "@/lib/utils";

/** Simple line icons in the style of the site's other icons (24px grid, currentColor stroke). */
export function SocialIcon({ network, className }: { network: SocialNetwork; className?: string }) {
  const common = { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, className: cn("size-5", className), "aria-hidden": true };
  switch (network) {
    case "instagram":
      return (
        <svg {...common}>
          <rect x="2" y="2" width="20" height="20" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case "facebook":
      return (
        <svg {...common}>
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common}>
          <path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
          <path d="m10 15 5-3-5-3z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg {...common}>
          <path d="M9 12a4 4 0 1 0 4 4V3c.5 2.7 2.4 4.6 5 5" />
        </svg>
      );
  }
}

/** Row of round icon links (44px tap targets). */
export function SocialLinksRow({ links, label, className, tone = "light" }: { links: { network: SocialNetwork; label: string; url: string }[]; label: string; className?: string; tone?: "light" | "dark" }) {
  if (!links.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label={label}>
      {links.map((l) => (
        <li key={l.network}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer me"
            aria-label={l.label}
            className={cn(
              "grid size-11 place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
              tone === "dark" ? "bg-bone/10 text-bone hover:bg-bone/20 focus-visible:outline-brass" : "bg-candy-pink text-rose-deep hover:bg-rose hover:text-white focus-visible:outline-rose",
            )}
          >
            <SocialIcon network={l.network} />
          </a>
        </li>
      ))}
    </ul>
  );
}
