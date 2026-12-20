import { notFound } from "next/navigation";
import { connection } from "next/server";
import { env } from "@/lib/config/env";
import { verifyMockSession } from "@/lib/providers/payments/mock";
import { formatMoney } from "@/lib/i18n/format";
import { withLocale } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { Button } from "@/components/ui/button";
import { completeMockCheckout } from "../../actions";

export async function generateMetadata() {
  return { title: (await getDictionary()).meta.demoCheckout, robots: { index: false } };
}

export default async function MockCheckout({ searchParams }: { searchParams: Promise<{ session?: string; return?: string }> }) {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const { session = "", return: ret = withLocale(locale, "/track") } = await searchParams;
  await connection(); // signature expiry check reads the clock
  if (env().APP_MODE !== "mock") notFound();
  const data = verifyMockSession(env().MOCK_WEBHOOK_SECRET, session);
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-md px-5 py-16 text-center">
      <p className="eyebrow">{t.mockCheckout.eyebrow}</p>
      <h1 className="mt-2 font-display text-4xl">{formatMoney(data.amountCents, locale)}</h1>
      <p className="mt-4 text-muted-foreground">{t.mockCheckout.body}</p>
      <form action={completeMockCheckout.bind(null, session, ret)} className="mt-8">
        <Button size="lg" className="w-full rounded-full">{t.mockCheckout.simulate}</Button>
      </form>
      <a href={ret} className="mt-4 inline-block text-sm underline underline-offset-4">{t.common.cancel}</a>
    </div>
  );
}
