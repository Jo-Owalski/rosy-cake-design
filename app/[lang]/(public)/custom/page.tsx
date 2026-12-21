import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { RequestForm } from "@/components/forms/request-form";
import { readState } from "@/lib/data";
import { publicCatalogue } from "@/lib/db/repos/public-catalogue";
import { addDays, localDate } from "@/lib/domain/dates";
import { fmt } from "@/lib/i18n/format";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { SectionBackground } from "@/components/section-background";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return pageMetadata(locale, "/custom", t.meta.customTitle, t.meta.customDescription);
}

export default async function CustomPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const kind = type === "catering" ? "catering" : "custom";
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const catalogue = publicCatalogue;
  const [settings, categories, products] = await Promise.all([readState((s) => s.settings), catalogue.listCategories(), catalogue.listProducts()]);
  const cats = categories.filter((c) => c.service === kind).map((c) => c.slug);
  const leads = products.filter((p) => cats.includes(p.category)).map((p) => p.leadTimeDays ?? settings.defaultLeadTimeDays);
  const lead = leads.length ? Math.max(...leads) : settings.defaultLeadTimeDays;
  const deliveryEnabled = settings.deliveryEnabled;
  // Catering has its own copy (owner text 2026-12-21); custom cakes keep theirs.
  const tc = t.custom;
  const c = kind === "catering"
    ? { intro: tc.cateringIntro, step1: tc.cateringStep1, step1Body: tc.cateringStep1Body, step2: tc.cateringStep2, step2Body: tc.cateringStep2Body, step3: tc.cateringStep3, step3Body: tc.cateringStep3Body, notice: tc.cateringNotice }
    : { intro: tc.intro, step1: tc.step1, step1Body: tc.step1Body, step2: tc.step2, step2Body: tc.step2Body, step3: tc.step3, step3Body: tc.step3Body, notice: tc.notice };
  return (
    <div className="relative isolate">
    <SectionBackground section="customPage" priority overlay="bg-bone/85" />
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 md:grid-cols-[0.8fr_1.2fr]">
      <div>
        <p className="eyebrow">{kind === "catering" ? t.custom.cateringEyebrow : t.custom.customEyebrow}</p>
        <h1 className="mt-2 font-display text-5xl">{kind === "catering" ? t.custom.cateringTitle : t.custom.customTitle}</h1>
        <p className="mt-5 text-muted-foreground">{c.intro}</p>
        <ol className="mt-8 space-y-4 text-sm">
          <li><strong>{c.step1}</strong> {c.step1Body}</li>
          <li><strong>{c.step2}</strong> {c.step2Body}</li>
          <li><strong>{c.step3}</strong> {c.step3Body}</li>
        </ol>
        <p className="mt-8 text-sm text-muted-foreground">{fmt(c.notice, { days: lead })}</p>
      </div>
      <div className="border border-line bg-ivory p-5 sm:p-8">
        <RequestForm kind={kind} locale={locale} t={t.custom} common={t.common} minDate={addDays(localDate(), lead)} deliveryEnabled={deliveryEnabled} />
      </div>
    </div>
    </div>
  );
}
