"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string; short: string; hint: string; tone: string };

/** Which item matches the current URL (catering shares /custom with ?type=catering). */
export function useActiveHref(items: NavItem[]) {
  const pathname = usePathname();
  const type = useSearchParams().get("type");
  const here = `${pathname}${type ? `?type=${type}` : ""}`;
  return items.find((i) => i.href === here)?.href ?? items.find((i) => !i.href.includes("?") && pathname.startsWith(i.href))?.href;
}

const link = "inline-flex h-10 items-center whitespace-nowrap rounded-full px-3.5 text-[0.95rem] font-semibold transition-colors";

/** Desktop navigation: short labels in pills, active page highlighted with aria-current. */
export function HeaderNav({ items, label }: { items: NavItem[]; label: string }) {
  const active = useActiveHref(items);
  return (
    <nav aria-label={label} className="hidden min-w-0 flex-1 justify-center lg:flex">
      <ul className="flex items-center gap-1">
        {items.map((n) => (
          <li key={n.href}>
            <Link href={n.href} aria-current={active === n.href ? "page" : undefined} className={cn(link, active === n.href ? "bg-shell text-rose-deep" : "text-ink hover:bg-shell/60 hover:text-rose-deep")}>
              {n.short}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Static version used while the navigation hydrates (no active state). */
export function HeaderNavFallback({ items, label }: { items: NavItem[]; label: string }) {
  return (
    <nav aria-label={label} className="hidden min-w-0 flex-1 justify-center lg:flex">
      <ul className="flex items-center gap-1">
        {items.map((n) => <li key={n.href}><Link href={n.href} className={cn(link, "text-ink hover:bg-shell/60 hover:text-rose-deep")}>{n.short}</Link></li>)}
      </ul>
    </nav>
  );
}

/** Sticky, translucent bar that gains a soft shadow once the page scrolls. */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header data-scrolled={scrolled || undefined} className="sticky top-0 z-30 border-b border-transparent bg-bone/85 backdrop-blur-md transition-shadow supports-[backdrop-filter]:bg-bone/70 data-[scrolled]:border-line data-[scrolled]:shadow-[0_6px_20px_-12px_rgba(43,27,61,0.25)]">
      {children}
    </header>
  );
}
