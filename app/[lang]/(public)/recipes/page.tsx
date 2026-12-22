import { readState } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { socialLinkList } from "@/lib/domain/social";
import { SocialLinksRow } from "@/components/layout/social-icons";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return pageMetadata(locale, "/recipes", t.recipes.title, t.recipes.description);
}

/** Recipes & ideas: placeholder until the recipes table is approved and built (TASKS.md). */
export default async function Recipes() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const social = await readState((s) => socialLinkList(s.settings.social));
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 text-center">
      <h1 className="font-display text-5xl">{t.recipes.title}</h1>
      <p className="mx-auto mt-4 max-w-md text-muted-foreground">{t.recipes.soon}</p>
      <SocialLinksRow links={social} label={t.footer.follow} className="mt-6 justify-center" />
    </div>
  );
}
