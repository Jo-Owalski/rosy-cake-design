"use client";

// Pattern from vercel/commerce components/layout/navbar/mobile-menu.tsx, on shadcn Sheet.
import Link from "next/link";
import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function MobileMenu({ items, title, openLabel, navLabel, children }: { items: { href: string; label: string }[]; title: string; openLabel: string; navLabel: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label={openLabel}><Menu className="size-5" /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="bg-ivory">
        <SheetHeader><SheetTitle className="font-display text-2xl font-medium">{title}</SheetTitle></SheetHeader>
        <nav aria-label={navLabel}>
          <ul className="grid gap-1 px-4">
            {items.map((n) => (
              <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)} className="block rounded-md px-2 py-3 text-lg hover:bg-shell">{n.label}</Link></li>
            ))}
          </ul>
          {children && <div className="mt-4 border-t border-line px-4 pt-2">{children}</div>}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
