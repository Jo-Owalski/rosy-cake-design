import { notFound } from "next/navigation";
import { connection } from "next/server";
import { env } from "@/lib/config/env";
import { verifyMockSession } from "@/lib/providers/payments/mock";
import { formatCAD } from "@/lib/domain/money";
import { Button } from "@/components/ui/button";
import { completeMockCheckout } from "../../actions";

export const metadata = { title: "Demo checkout", robots: { index: false } };

export default async function MockCheckout({ searchParams }: { searchParams: Promise<{ session?: string; return?: string }> }) {
  const { session = "", return: ret = "/track" } = await searchParams;
  await connection(); // signature expiry check reads the clock
  if (env().APP_MODE !== "mock") notFound();
  const data = verifyMockSession(env().MOCK_WEBHOOK_SECRET, session);
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-md px-5 py-16 text-center">
      <p className="eyebrow">Demo payment</p>
      <h1 className="mt-2 font-display text-4xl">{formatCAD(data.amountCents)}</h1>
      <p className="mt-4 text-muted-foreground">This simulates Stripe Checkout. No card is charged. In live mode, customers go to Stripe&apos;s hosted page and the order is updated only from Stripe&apos;s signed webhook.</p>
      <form action={completeMockCheckout.bind(null, session, ret)} className="mt-8">
        <Button size="lg" className="w-full rounded-full">Simulate successful payment</Button>
      </form>
      <a href={ret} className="mt-4 inline-block text-sm underline underline-offset-4">Cancel</a>
    </div>
  );
}
