import { readState } from "@/lib/data";
import { formatCAD } from "@/lib/domain/money";
import { Card, Flash, PageTitle } from "@/components/admin";
import { promotionToggleAction } from "../../actions";

export const metadata = { title: "Promotions" };

export default async function Promotions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const promos = await readState((s) => s.promotions);
  return (
    <>
      <PageTitle title="Promotions" />
      <Flash msg={sp.msg} error={sp.error} />
      <div className="grid gap-4 md:grid-cols-2">
        {promos.map((p) => (
          <Card key={p.id} title={p.name}>
            <dl className="grid grid-cols-2 gap-1 text-sm">
              <dt className="text-muted">Code</dt><dd>{p.code ?? "automatic"}</dd>
              <dt className="text-muted">Discount</dt><dd>{p.kind === "percent" ? `${p.value / 100}%` : formatCAD(p.value)}</dd>
              <dt className="text-muted">Minimum spend</dt><dd>{formatCAD(p.minSpendCents)}</dd>
              <dt className="text-muted">Ends</dt><dd>{p.endsAt?.slice(0, 10) ?? "—"}</dd>
              <dt className="text-muted">Used</dt><dd>{p.usageCount}{p.usageLimit !== null ? ` / ${p.usageLimit}` : ""}</dd>
            </dl>
            <form action={promotionToggleAction.bind(null, p.id)} className="mt-3"><button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm">{p.active ? "Pause" : "Activate"}</button></form>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">Creating promotions from this screen is part of phase 5. The server validates validity dates, minimum spend and usage caps at checkout.</p>
    </>
  );
}
