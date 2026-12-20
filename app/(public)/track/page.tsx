import { redirect } from "next/navigation";

export const metadata = { title: "Track an order", robots: { index: false } };

async function go(form: FormData) {
  "use server";
  const raw = String(form.get("link") ?? "").trim();
  const token = raw.split("/track/").pop()?.split("?")[0]?.replace(/[^A-Za-z0-9_-]/g, "") ?? "";
  redirect(token ? `/track/${token}` : "/track?missing=1");
}

export default async function TrackIndex({ searchParams }: { searchParams: Promise<{ missing?: string; expired?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <h1 className="font-display text-5xl">Track an order</h1>
      <p className="mt-4 text-muted">Use the private link from your confirmation. We never ask you to create an account.</p>
      {sp.missing && <p role="alert" className="mt-4 rounded-xl bg-shell px-4 py-3 text-sm">We couldn&apos;t find that order. Check the link or contact us.</p>}
      {sp.expired && <p role="alert" className="mt-4 rounded-xl bg-shell px-4 py-3 text-sm">That payment session expired. Open your order link to try again.</p>}
      <form action={go} className="mt-8 flex gap-2">
        <label htmlFor="link" className="sr-only">Tracking link or code</label>
        <input id="link" name="link" className="input" placeholder="Paste your tracking link" required />
        <button className="btn btn-primary">Open</button>
      </form>
    </div>
  );
}
