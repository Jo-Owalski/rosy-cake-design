import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openTracking } from "../actions";
import { getDictionary } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getDictionary()).meta.track, robots: { index: false } };
}

export default async function TrackIndex({ searchParams }: { searchParams: Promise<{ missing?: string; expired?: string }> }) {
  const sp = await searchParams;
  const dict = await getDictionary();
  const t = dict.track;
  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <h1 className="font-display text-5xl">{t.title}</h1>
      <p className="mt-4 text-muted-foreground">{t.intro}</p>
      {sp.missing && <p role="alert" className="mt-4 bg-shell px-4 py-3 text-sm">{t.missing}</p>}
      {sp.expired && <p role="alert" className="mt-4 bg-shell px-4 py-3 text-sm">{t.expired}</p>}
      <form action={openTracking} className="mt-8 flex gap-2">
        <label htmlFor="link" className="sr-only">{t.linkLabel}</label>
        <Input id="link" name="link" placeholder={t.linkPlaceholder} required className="bg-card" />
        <Button>{dict.common.open}</Button>
      </form>
    </div>
  );
}
