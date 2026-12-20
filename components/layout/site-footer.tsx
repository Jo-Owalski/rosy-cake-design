import Link from "next/link";
import type { BusinessSettings } from "@/lib/db/types";

export function SiteFooter({ s }: { s: BusinessSettings }) {
  return (
    <footer className="mt-auto bg-chocolate text-bone">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-display text-3xl uppercase tracking-[0.14em]">{s.brand.name}</p>
          <p className="mt-3 max-w-sm text-sm text-bone/75">{s.brand.tagline}. Pickup and local delivery.</p>
        </div>
        <div className="space-y-1.5 text-sm">
          <p className="eyebrow mb-2 !text-brass">Visit & contact</p>
          <p>{s.address}</p>
          <p><a className="underline-offset-4 hover:underline" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></p>
          <p>{s.contactPhone}</p>
        </div>
        <div className="text-sm">
          <p className="eyebrow mb-2 !text-brass">Hours</p>
          <dl className="space-y-1">
            {s.openingHours.map((h) => (
              <div key={h.day} className="flex justify-between gap-4"><dt>{h.day}</dt><dd className="text-bone/80">{h.hours}</dd></div>
            ))}
          </dl>
        </div>
      </div>
      <div className="border-t border-bone/15">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-5 text-xs text-bone/70">
          <p>© {s.brand.name}</p>
          <p className="flex gap-4"><Link href="/policies" className="hover:underline">Policies & allergens</Link><Link href="/admin" className="hover:underline">Owner login</Link></p>
        </div>
      </div>
    </footer>
  );
}
