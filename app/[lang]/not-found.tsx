import Link from "next/link";
import { Button } from "@/components/ui/button";
import { withLocale } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export default async function NotFound() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="eyebrow">{t.notFound.eyebrow}</p>
      <h1 className="mt-2 font-display text-5xl">{t.notFound.title}</h1>
      <Button asChild size="lg" className="mt-8 rounded-full"><Link href={withLocale(locale, "/")}>{t.notFound.back}</Link></Button>
    </main>
  );
}
