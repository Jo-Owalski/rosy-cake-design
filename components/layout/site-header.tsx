import Link from "next/link";
import { Suspense } from "react";
import { MobileMenu } from "./mobile-menu";
import { CartSheet } from "@/components/cart/cart-sheet";
import { Button } from "@/components/ui/button";

export const NAV = [
  { href: "/menu", label: "Cakes & cupcakes" },
  { href: "/custom", label: "Custom & wedding" },
  { href: "/custom?type=catering", label: "Catering" },
  { href: "/track", label: "Track an order" },
];

// Navbar pattern from vercel/commerce components/layout/navbar (MIT), restyled.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-bone/90 backdrop-blur supports-[backdrop-filter]:bg-bone/75">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-2.5">
        <div className="flex items-center gap-2">
          <MobileMenu items={NAV} />
          <Link href="/" className="flex items-center gap-3" aria-label="Rosy Cake Design — home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.svg" alt="" width={56} height={56} className="size-14" />
            <span className="hidden font-display text-xl uppercase tracking-[0.18em] lg:inline">Rosy Cake Design</span>
          </Link>
        </div>
        <nav aria-label="Main" className="hidden items-center gap-6 text-sm md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="transition-colors hover:text-rose">{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild className="hidden rounded-full sm:inline-flex"><Link href="/menu">Order a cake</Link></Button>
          <Suspense fallback={<span className="size-9" />}>
            <CartSheet />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
