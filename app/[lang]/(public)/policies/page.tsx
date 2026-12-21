import { readState } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import { localizeSettings } from "@/lib/i18n/content";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return pageMetadata(locale, "/policies", t.meta.policies, t.meta.policiesDescription);
}

export default async function Policies() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const policies = await readState((s) => localizeSettings(s.settings, locale).policies);
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <h1 className="font-display text-5xl">{t.policies.title}</h1>
      <div className="mt-10 divide-y divide-line">
        {policies.map((p) => (
          <section key={p.title} className="py-6">
            <h2 className="font-display text-2xl">{p.title}</h2>
            <p className="mt-2 whitespace-pre-line text-muted-foreground">{p.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
