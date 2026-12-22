import { storeFor } from "@/lib/db/repos";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { Button } from "@/components/ui/button";

/** After checkout. The link appears once the provider has confirmed the payment (webhook). */
export default async function BookThanks({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const p = sp.p ?? "";
  const sess = sp.s ?? "";
  const purchase = (await storeFor({ digital: true })).read((s) => (s.digitalPurchases ?? []).find((x) => x.id === p && x.stripeSessionId === sess) ?? null);
  const paid = purchase?.status === "paid";
  return (
    <div className="mx-auto max-w-xl px-5 py-14 text-center">
      <h1 className="font-display text-4xl">{t.book.thanksTitle}</h1>
      {paid ? (
        <>
          <p className="mt-4 text-muted-foreground">{t.book.thanksPaid}</p>
          <Button asChild size="lg" className="mt-6 h-12 rounded-full"><a href={`/api/book/download/now?p=${encodeURIComponent(p)}&s=${encodeURIComponent(sess)}`}>{t.book.download}</a></Button>
        </>
      ) : (
        <p className="mt-4 text-muted-foreground">{t.book.thanksPending}</p>
      )}
      <p className="mt-6 text-sm text-muted-foreground">{t.book.emailNote}</p>
    </div>
  );
}
