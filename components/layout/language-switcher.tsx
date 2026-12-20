"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";
import { localeFromPath, withLocale, type Locale } from "@/lib/i18n/config";

/** Switches to the other language on the same page, keeping the query string. */
export function LanguageSwitcher({ target, label, text, className }: { target: Locale; label: string; text: string; className?: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const href = withLocale(target, `${pathname}${search ? `?${search}` : ""}`);
  return (
    <Link href={href} hrefLang={target} lang={target} aria-label={label} prefetch={false} className={cn("inline-flex items-center gap-1.5 text-sm transition-colors hover:text-rose", className)} data-current={localeFromPath(pathname) ?? undefined}>
      <Languages className="size-4" aria-hidden />
      <span>{text}</span>
    </Link>
  );
}

/** Static fallback (no client hooks) shown while the switcher hydrates inside Suspense. */
export function LanguageSwitcherFallback({ target, text, className }: { target: Locale; text: string; className?: string }) {
  return (
    <a href={`/${target}`} hrefLang={target} lang={target} className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
      <Languages className="size-4" aria-hidden />
      <span>{text}</span>
    </a>
  );
}
