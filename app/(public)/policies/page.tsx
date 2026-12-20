import { readState } from "@/lib/data";

export const metadata = { title: "Policies & allergens" };

export default async function Policies() {
  const policies = await readState((s) => s.settings.policies);
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <h1 className="font-display text-5xl">Policies & allergens</h1>
      <div className="mt-10 divide-y divide-line">
        {policies.map((p) => (
          <section key={p.title} className="py-6">
            <h2 className="font-display text-2xl">{p.title}</h2>
            <p className="mt-2 whitespace-pre-line text-muted-foreground">{p.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
