"use client";

// Adapted from vercel/commerce components/product/variant-selector.tsx (MIT): the chosen
// variant is a URL search param (?size=<id>), so the selection is linkable and the server
// can render the right price. Shopify option matrices are replaced by our simple sizes.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { localeTag, type Locale } from "@/lib/i18n/config";

type Variant = { id: string; label: string; servings: string; priceCents: number };
const cad = (c: number, locale: Locale) => new Intl.NumberFormat(localeTag[locale], { style: "currency", currency: "CAD" }).format(c / 100);

export function useSelectedVariant(variants: Variant[]) {
  const params = useSearchParams();
  return variants.find((v) => v.id === params.get("size")) ?? variants[0];
}

export function VariantSelector({ variants, locale, label }: { variants: Variant[]; locale: Locale; label: string }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const selected = useSelectedVariant(variants);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
        {variants.map((v) => {
          const active = v.id === selected.id;
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                const next = new URLSearchParams(params.toString());
                next.set("size", v.id);
                router.replace(`${pathname}?${next.toString()}`, { scroll: false });
              }}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-colors",
                active ? "border-rose ring-1 ring-rose" : "border-line hover:border-rose/60",
              )}
            >
              <span>
                {v.label}
                <span className="block text-xs text-muted-foreground">{v.servings}</span>
              </span>
              <span className="font-semibold">{cad(v.priceCents, locale)}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
