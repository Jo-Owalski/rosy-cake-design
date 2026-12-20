"use client";

// Pattern from vercel/commerce components/layout/navbar/mobile-menu.tsx, on shadcn Sheet
// (Radix Dialog: focus trap, Escape, scroll lock).
import Link from "next/link";
import { Suspense, useState } from "react";
import { ChevronRight, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useActiveHref, type NavItem } from "./header-nav";

function Tiles({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  const active = useActiveHref(items);
  return <TileList items={items} active={active} onNavigate={onNavigate} />;
}

function TileList({ items, active, onNavigate }: { items: NavItem[]; active?: string; onNavigate: () => void }) {
  return (
    <ul className="grid gap-2">
      {items.map((n) => (
        <li key={n.href}>
          <Link href={n.href} onClick={onNavigate} aria-current={active === n.href ? "page" : undefined} className={cn("flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-ink ring-rose-deep transition-[filter] hover:brightness-95 aria-[current=page]:ring-2", n.tone)}>
            <span className="grid flex-1">
              <span className="font-display text-xl">{n.label}</span>
              <span className="text-sm text-muted-foreground">{n.hint}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-rose-deep" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function MobileMenu({ items, title, description, openLabel, navLabel, cta, toggle, contact }: {
  items: NavItem[];
  title: string;
  description: string;
  openLabel: string;
  navLabel: string;
  cta: { href: string; label: string };
  toggle: React.ReactNode;
  contact?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11 rounded-full lg:hidden" aria-label={openLabel}><Menu className="size-6" /></Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-bone motion-reduce:!animate-none sm:max-w-md">
        <SheetHeader className="pb-2">
          <SheetTitle className="font-display text-3xl">{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <nav aria-label={navLabel} className="grid gap-5 px-4 pb-8">
          <Suspense fallback={<TileList items={items} onNavigate={close} />}>
            <Tiles items={items} onNavigate={close} />
          </Suspense>
          <Button asChild size="lg" className="h-12 rounded-full text-base"><Link href={cta.href} onClick={close}>{cta.label}</Link></Button>
          <div className="flex justify-center">{toggle}</div>
          {contact}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
