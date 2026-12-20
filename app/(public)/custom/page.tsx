import type { Metadata } from "next";
import { RequestForm } from "@/components/RequestForm";
import { readState } from "@/lib/data";
import { addDays, localDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Custom cakes, weddings & catering", description: "Request a custom cake, wedding cake or dessert catering quote in Calgary." };

export default async function CustomPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const kind = type === "catering" ? "catering" : "custom";
  const lead = await readState((s) => s.products.find((p) => p.category === kind)?.leadTimeDays ?? s.settings.defaultLeadTimeDays);
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 md:grid-cols-[0.8fr_1.2fr]">
      <div>
        <p className="eyebrow">{kind === "catering" ? "Catering" : "Custom & wedding"}</p>
        <h1 className="mt-2 font-display text-5xl">{kind === "catering" ? "Plan your dessert table" : "Tell us about your cake"}</h1>
        <p className="mt-5 text-muted">A short description is all we need. Photos of ideas you love are welcome but optional — we&apos;ll design something original rather than replicate a picture.</p>
        <ol className="mt-8 space-y-4 text-sm">
          <li><strong>1. Send your request.</strong> We review it, usually within two business days (demo wording).</li>
          <li><strong>2. Receive a quote.</strong> Accept it online when you&apos;re happy.</li>
          <li><strong>3. Pay the deposit.</strong> Your date is confirmed.</li>
        </ol>
        <p className="mt-8 text-sm text-muted">Please allow at least {lead} days. For allergies, tell us below — we&apos;ll advise honestly; we can&apos;t guarantee allergen-free products.</p>
      </div>
      <div className="rounded-2xl border border-line bg-ivory p-5 sm:p-8">
        <RequestForm kind={kind} minDate={addDays(localDate(), lead)} />
      </div>
    </div>
  );
}
