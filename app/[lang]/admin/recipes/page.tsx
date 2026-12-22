import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { withLocale } from "@/lib/i18n/config";
import { formatDay } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).recipes.title };
}

/** Recipes & ideas: French and English posts are written separately; each language lists its own. */
export default async function AdminRecipes() {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.recipes;
  const list = await readAdminScope({ recipes: true }, (s) => [...(s.recipes ?? [])].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)));
  const L = (p: string) => withLocale(locale, p);
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <Button asChild><Link href={L("/admin/recipes/new?lang=fr")}>{t.newFr}</Link></Button>
        <Button asChild variant="outline"><Link href={L("/admin/recipes/new?lang=en")}>{t.newEn}</Link></Button>
      </PageHeader>
      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => (
            <li key={r.id}>
              <Link href={L(`/admin/recipes/${r.id}`)} className="block rounded-lg border border-line bg-card p-4 hover:border-rose">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold uppercase">{r.locale}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-2 font-medium">{r.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatDay(r.updatedAt.slice(0, 10), locale)}{r.translationOf ? ` · ${t.linked}` : ""}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
