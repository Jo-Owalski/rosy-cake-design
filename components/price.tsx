import { localeTag, type Locale } from "@/lib/i18n/config";

// Adapted from vercel/commerce components/price.tsx (MIT): integer cents, CAD, locale-aware.
export function Price({ cents, className, prefix, locale = "en" }: { cents: number; className?: string; prefix?: string; locale?: Locale }) {
  return (
    <p suppressHydrationWarning className={className}>
      {prefix ? `${prefix} ` : ""}
      {new Intl.NumberFormat(localeTag[locale], { style: "currency", currency: "CAD" }).format(cents / 100)}
    </p>
  );
}
