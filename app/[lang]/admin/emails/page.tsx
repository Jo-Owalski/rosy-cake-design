import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { emailSamples } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";
import { locales, withLocale } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/seo";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).emails.title };
}

/** Owner-only preview of every email the app sends, in English and French, with sample data. */
export default async function EmailPreviews({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const locale = await getLocale();
  const t = (await getAdminDictionary(locale)).emails;
  const { lang } = await searchParams;
  const shown = lang === "en" || lang === "fr" ? lang : locale;
  const footer = await readAdminScope({}, (s) => footerFrom(s.settings));
  const samples = emailSamples(shown, footer, siteUrl());
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <nav className="mb-6 flex gap-4 text-sm" aria-label={t.language}>
        {locales.map((l) => (
          <Link key={l} href={withLocale(locale, `/admin/emails?lang=${l}`)} aria-current={shown === l ? "page" : undefined} className={shown === l ? "border-b-2 border-rose pb-1 font-semibold" : "pb-1 text-muted-foreground"}>
            {l === "fr" ? "Français" : "English"}
          </Link>
        ))}
      </nav>
      <div className="grid gap-8 xl:grid-cols-2">
        {samples.map((s) => (
          <section key={s.key} className="grid gap-2">
            <h2 className="font-display text-xl">{s.label}</h2>
            <p className="text-sm text-muted-foreground">{fmt(t.subject, { subject: s.email.subject })}</p>
            {/* Rendered in a sandboxed frame: the email's own styles cannot touch the dashboard. */}
            <iframe title={s.label} srcDoc={s.email.html} sandbox="" className="h-[720px] w-full rounded-lg border border-line bg-white" />
          </section>
        ))}
      </div>
    </>
  );
}
