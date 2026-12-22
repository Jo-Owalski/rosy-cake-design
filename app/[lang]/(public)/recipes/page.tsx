import Image from "next/image";
import Link from "next/link";
import { storeFor } from "@/lib/db/repos";
import { pageMetadata } from "@/lib/seo";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { withLocale } from "@/lib/i18n/config";
import { socialLinkList } from "@/lib/domain/social";
import { SocialLinksRow } from "@/components/layout/social-icons";
import { publishedRecipes } from "@/lib/services/recipes";
import { fmt } from "@/lib/i18n/format";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return pageMetadata(locale, "/recipes", t.recipes.title, t.recipes.description);
}

/** Recipes & ideas: only the posts written in this language (FR and EN are written separately). */
export default async function Recipes() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const { list, social } = (await storeFor({ recipes: true })).read((s) => ({ list: publishedRecipes(s, locale), social: socialLinkList(s.settings.social) }));
  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:py-14">
      <h1 className="font-display text-4xl sm:text-5xl">{t.recipes.title}</h1>
      <p className="mt-2 max-w-xl text-muted-foreground">{t.recipes.description}</p>
      {list.length === 0 ? (
        <div className="py-16 text-center">
          <p className="mx-auto max-w-md text-muted-foreground">{t.recipes.soon}</p>
          <SocialLinksRow links={social} label={t.footer.follow} className="mt-6 justify-center" />
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-8 lg:grid-cols-3">
          {list.map((r, i) => {
            const total = (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0);
            return (
              <li key={r.id}>
                <Link href={withLocale(locale, `/recipes/${r.slug}`)} className="group block">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-shell">
                    {r.coverPath && <Image src={r.coverPath} alt={r.coverAlt || r.title} fill priority={i < 2} sizes="(min-width: 1024px) 33vw, 50vw" className="object-cover transition-transform group-hover:scale-[1.02]" />}
                  </div>
                  <h2 className="mt-2 font-display text-lg leading-tight group-hover:text-rose sm:text-2xl">{r.title}</h2>
                  {total > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{fmt(t.recipes.totalTime, { minutes: total })}</p>}
                  {r.summary && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground sm:text-sm">{r.summary}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
