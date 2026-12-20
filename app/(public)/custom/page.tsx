import type { Metadata } from "next";
import { RequestForm } from "@/components/forms/request-form";
import { readState } from "@/lib/data";
import { addDays, localDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Custom cakes, weddings & catering", description: "Request a custom cake, wedding cake or dessert catering quote in Calgary." };

export default async function CustomPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const kind = type === "catering" ? "catering" : "custom";
  const { lead, deliveryEnabled } = await readState((s) => {
    const cats = s.categories.filter((c) => c.service === kind).map((c) => c.slug);
    const leads = s.products.filter((p) => cats.includes(p.category)).map((p) => p.leadTimeDays ?? s.settings.defaultLeadTimeDays);
    return { lead: leads.length ? Math.max(...leads) : s.settings.defaultLeadTimeDays, deliveryEnabled: s.settings.deliveryEnabled };
  });
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 md:grid-cols-[0.8fr_1.2fr]">
      <div>
        <p className="eyebrow">{kind === "catering" ? "Catering" : "Custom & wedding"}</p>
        <h1 className="mt-2 font-display text-5xl">{kind === "catering" ? "Plan your dessert table" : "Tell us about your cake"}</h1>
        <p className="mt-5 text-muted-foreground">A short description is all we need. Photos of ideas you love are welcome but optional. We&apos;ll design something original rather than replicate a picture.</p>
        <ol className="mt-8 space-y-4 text-sm">
          <li><strong>1. Send your request.</strong> We review it and reply with questions or a quote.</li>
          <li><strong>2. Receive a quote.</strong> Accept it online when you&apos;re happy.</li>
          <li><strong>3. Pay the deposit.</strong> Your date is confirmed.</li>
        </ol>
        <p className="mt-8 text-sm text-muted-foreground">Please allow at least {lead} days. For allergies, tell us below. We&apos;ll advise honestly; we can&apos;t guarantee allergen-free products.</p>
      </div>
      <div className="border border-line bg-ivory p-5 sm:p-8">
        <RequestForm kind={kind} minDate={addDays(localDate(), lead)} deliveryEnabled={deliveryEnabled} />
      </div>
    </div>
  );
}
