"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { WhatsAppLogo } from "@/components/brand/whatsapp-logo";

/**
 * Thumb-reach bar on phones: Order + WhatsApp, always visible. Hidden on pages that already have
 * their own main action (product page, checkout, payment) so it never covers a form button.
 */
export function MobileActionBar({ orderHref, orderLabel, whatsappHref, whatsappLabel, label }: { orderHref: string; orderLabel: string; whatsappHref: string | null; whatsappLabel: string; label: string }) {
  const path = usePathname() ?? "";
  if (/\/(menu\/[^/]+|checkout|pay)(\/|$)/.test(path)) return null;
  return (
    <>
      <div aria-hidden className="h-20 lg:hidden" />
      <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bone/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md gap-2">
          <Link href={orderHref} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-rose font-semibold text-white shadow-sm active:brightness-95">
            <ShoppingBag className="size-5" aria-hidden />
            {orderLabel}
          </Link>
          {whatsappHref && (
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-rose/30 bg-candy-mint font-semibold text-ink active:brightness-95">
              <WhatsAppLogo className="size-6" />
              {whatsappLabel}
            </a>
          )}
        </div>
      </nav>
    </>
  );
}
