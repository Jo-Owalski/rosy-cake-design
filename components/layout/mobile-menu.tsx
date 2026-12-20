"use client";

// Pattern from vercel/commerce components/layout/navbar/mobile-menu.tsx, on shadcn Sheet.
import Link from "next/link";
import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function MobileMenu({ items }: { items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu"><Menu className="size-5" /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="bg-ivory">
        <SheetHeader><SheetTitle className="font-display text-2xl font-normal">Menu</SheetTitle></SheetHeader>
        <nav aria-label="Mobile">
          <ul className="grid gap-1 px-4">
            {[{ href: "/", label: "Home" }, ...items].map((n) => (
              <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)} className="block rounded-md px-2 py-3 text-lg hover:bg-shell">{n.label}</Link></li>
            ))}
          </ul>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
