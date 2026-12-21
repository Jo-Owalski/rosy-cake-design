import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { withLocale } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).pay.title, robots: { index: false } };
}

const STATES = ["paid", "thanks", "cancelled", "expired", "invalid", "unavailable"] as const;

/** Where the "Pay now" link lands when there is nothing to pay, after paying, or with a bad link. */
export default async function PayDone({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const locale = await getLocale();
  const t = (await getDictionary(locale)).pay;
  const s = (STATES as readonly string[]).includes(state ?? "") ? (state as (typeof STATES)[number]) : "invalid";
  const copy = { paid: [t.paidTitle, t.paidBody], thanks: [t.thanksTitle, t.thanksBody], cancelled: [t.cancelledTitle, t.cancelledBody], expired: [t.expiredTitle, t.expiredBody], invalid: [t.invalidTitle, t.invalidBody], unavailable: [t.unavailableTitle, t.unavailableBody] }[s];
  return (
    <div className="mx-auto max-w-xl px-5 py-16 text-center">
      <p className="eyebrow">{t.title}</p>
      <h1 className="mt-2 font-display text-4xl">{copy[0]}</h1>
      <p className="mt-4 text-muted-foreground">{copy[1]}</p>
      <Button asChild className="mt-8 rounded-full"><Link href={withLocale(locale, "/")}>{t.back}</Link></Button>
    </div>
  );
}
