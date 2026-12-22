import Link from "next/link";
import type { BusinessSettings } from "@/lib/db/types";
import { withLocale, type Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";
import { whatsappLink } from "@/lib/domain/phone";
import { socialLinkList } from "@/lib/domain/social";
import { SocialLinksRow } from "./social-icons";
import { WhatsAppLogo } from "@/components/brand/whatsapp-logo";

export function SiteFooter({ s, locale, t }: { s: BusinessSettings; locale: Locale; t: Dictionary["footer"] }) {
  return (
    <footer className="mt-auto bg-chocolate text-bone">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-display text-3xl uppercase tracking-[0.14em]">{s.brand.name}</p>
          <p className="mt-3 max-w-sm text-sm text-bone/75">{s.brand.tagline}. {t.pickupDelivery}</p>
          <SocialLinksRow links={socialLinkList(s.social)} label={t.follow} tone="dark" className="mt-5" />
        </div>
        <div className="space-y-1.5 text-sm">
          <p className="eyebrow mb-2 !text-brass">{t.visit}</p>
          <p>{s.address}</p>
          <p><a className="underline-offset-4 hover:underline" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></p>
          <p>{s.contactPhone}</p>
          {s.whatsappBusinessE164 && <p><a className="inline-flex items-center gap-2 underline underline-offset-4 hover:text-brass" href={whatsappLink(s.whatsappBusinessE164)} target="_blank" rel="noopener noreferrer"><WhatsAppLogo className="size-5" />{t.whatsapp}</a></p>}
        </div>
        <div className="text-sm">
          <p className="eyebrow mb-2 !text-brass">{t.hours}</p>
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
          <p className="flex gap-4"><Link href={withLocale(locale, "/policies")} className="hover:underline">{t.policies}</Link><Link href={withLocale(locale, "/admin")} className="hover:underline">{t.ownerLogin}</Link></p>
        </div>
      </div>
    </footer>
  );
}
