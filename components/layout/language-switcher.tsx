"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { localeFromPath, locales, withLocale, type Locale } from "@/lib/i18n/config";

const segment = "inline-flex min-w-11 items-center justify-center rounded-full px-3 text-sm font-semibold uppercase transition-colors";

/**
 * EN/FR segmented toggle: both languages visible, the current one highlighted. The other
 * language links to the same page and keeps the query string.
 */
export function LanguageSwitcher({ current, label, otherLabel, className, size = "md" }: { current: Locale; label: string; otherLabel: string; className?: string; size?: "md" | "lg" }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const h = size === "lg" ? "h-12" : "h-9";
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-full border border-line bg-ivory p-0.5", className)}>
      {locales.map((l) =>
        l === current ? (
          <span key={l} aria-current="true" lang={l} className={cn(segment, h, "bg-rose text-white")}>{l}</span>
        ) : (
          <Link key={l} href={withLocale(l, `${pathname}${search ? `?${search}` : ""}`)} hrefLang={l} lang={l} aria-label={otherLabel} prefetch={false} data-current={localeFromPath(pathname) ?? undefined} className={cn(segment, h, "text-ink hover:bg-shell")}>
            {l}
          </Link>
        ),
      )}
    </div>
  );
}

/** Static fallback (no client hooks) shown while the toggle hydrates inside Suspense. */
export function LanguageSwitcherFallback({ current, label, otherLabel, className, size = "md" }: { current: Locale; label: string; otherLabel: string; className?: string; size?: "md" | "lg" }) {
  const h = size === "lg" ? "h-12" : "h-9";
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-full border border-line bg-ivory p-0.5", className)}>
      {locales.map((l) =>
        l === current ? (
          <span key={l} aria-current="true" lang={l} className={cn(segment, h, "bg-rose text-white")}>{l}</span>
        ) : (
          <a key={l} href={`/${l}`} hrefLang={l} lang={l} aria-label={otherLabel} className={cn(segment, h, "text-ink hover:bg-shell")}>{l}</a>
        ),
      )}
    </div>
  );
}
