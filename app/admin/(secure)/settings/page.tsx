import { readState } from "@/lib/data";
import { Card, Flash, PageTitle } from "@/components/admin";
import { AI_REGISTRY } from "@/lib/providers/ai";
import { resetDemoAction, settingsAction } from "../../actions";
import { env, liveSendsAllowed } from "@/lib/config/env";

export const metadata = { title: "Settings" };

const COLOR_LABELS = { rose: "Rose (accent / buttons)", roseDeep: "Rose deep (hover)", shell: "Shell", ink: "Ink (text)", bone: "Bone (background)", sage: "Sage", chocolate: "Chocolate", brass: "Brass" } as const;

function F({ id, label, ...rest }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="field"><label htmlFor={id}>{label}</label><input id={id} name={id} className="input" {...rest} /></div>
  );
}

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await readState((st) => st.settings);
  const mode = env().APP_MODE;
  return (
    <>
      <PageTitle title="Settings" />
      <Flash msg={sp.msg} error={sp.error} />
      <form action={settingsAction} className="grid gap-6">
        <Card title="Business">
          <div className="grid gap-3 md:grid-cols-2">
            <F id="name" label="Business name" defaultValue={s.brand.name} required />
            <F id="tagline" label="Tagline" defaultValue={s.brand.tagline} />
            <F id="contactEmail" label="Contact email" type="email" defaultValue={s.contactEmail} />
            <F id="contactPhone" label="Phone" defaultValue={s.contactPhone} />
            <F id="address" label="Address / pickup note" defaultValue={s.address} />
            <F id="interacEmail" label="Interac e-Transfer email" type="email" defaultValue={s.interacEmail} />
            <F id="heroTitle" label="Home headline" defaultValue={s.hero.title} />
            <F id="heroBody" label="Home intro" defaultValue={s.hero.body} />
          </div>
        </Card>
        <Card title="Orders, capacity & money">
          <div className="grid gap-3 md:grid-cols-3">
            <F id="defaultLeadTimeDays" label="Default lead time (days)" type="number" defaultValue={s.defaultLeadTimeDays} />
            <F id="dailyCapacity" label="Cakes per day (capacity)" type="number" defaultValue={s.dailyCapacity} />
            <F id="balanceDueDaysBefore" label="Balance due (days before)" type="number" defaultValue={s.balanceDueDaysBefore} />
            <F id="depositPct" label="Default deposit %" type="number" step="0.01" defaultValue={s.defaultDepositBps / 100} />
            <F id="taxPct" label="Tax %" type="number" step="0.01" defaultValue={s.taxBps / 100} />
            <F id="taxLabel" label="Tax label" defaultValue={s.taxLabel} />
            <F id="deliveryFee" label="Delivery fee (CAD)" defaultValue={(s.deliveryFeeCents / 100).toFixed(2)} />
            <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="deliveryEnabled" defaultChecked={s.deliveryEnabled} /> Offer delivery</label>
          </div>
          <div className="field mt-3"><label htmlFor="blockedDates">Blocked dates (YYYY-MM-DD, comma separated)</label><input id="blockedDates" name="blockedDates" defaultValue={s.blockedDates.join(", ")} className="input" /></div>
          <p className="mt-2 text-xs text-muted">Tax treatment needs your accountant&apos;s confirmation before launch. Product-level deposit % overrides the default.</p>
        </Card>
        <Card title="Brand colours (from your logo)">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            {(Object.keys(COLOR_LABELS) as (keyof typeof COLOR_LABELS)[]).map((k) => (
              <div key={k} className="field"><label htmlFor={k}>{COLOR_LABELS[k]}</label><div className="flex gap-2"><span className="h-11 w-11 shrink-0 rounded-lg border border-line" style={{ background: s.brand.colors[k] }} /><input id={k} name={k} defaultValue={s.brand.colors[k]} pattern="#[0-9a-fA-F]{6}" className="input font-mono" /></div></div>
            ))}
          </div>
        </Card>
        <Card title="WhatsApp assistant (AI)">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="field"><label htmlFor="aiProvider">Provider</label><select id="aiProvider" name="aiProvider" defaultValue={s.ai.provider} className="input">{Object.keys(AI_REGISTRY).map((p) => <option key={p}>{p}</option>)}</select></div>
            <div className="field"><label htmlFor="aiModel">Model</label><select id="aiModel" name="aiModel" defaultValue={s.ai.model} className="input">{Object.entries(AI_REGISTRY).flatMap(([p, ms]) => ms.map((m) => <option key={m} value={m}>{p} · {m}</option>))}</select></div>
            <div className="field md:col-span-2"><label htmlFor="aiInstructions">Assistant instructions</label><textarea id="aiInstructions" name="aiInstructions" defaultValue={s.ai.instructions} className="input" /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="aiEnabled" defaultChecked={s.ai.enabled} /> Assistant enabled</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="whatsappAutoReplyEnabled" defaultChecked={s.whatsappAutoReplyEnabled} /> Global WhatsApp auto-reply (kill switch)</label>
          </div>
          <p className="mt-2 text-xs text-muted">Model must be in the approved registry. API keys are never entered here in mock mode; the encrypted credential screen comes with phase 4.</p>
        </Card>
        <div><button className="btn btn-primary">Save settings</button></div>
      </form>
      <Card title="Environment" className="mt-8">
        <p className="text-sm">Mode: <strong>{mode}</strong> · Live sends/charges: <strong>{liveSendsAllowed() ? "enabled" : "disabled"}</strong></p>
        <p className="mt-1 text-xs text-muted">Mode and bootstrap secrets are set in the deployment environment, never in the browser.</p>
        {mode === "mock" && <form action={resetDemoAction} className="mt-3"><button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm">Reset demo data</button></form>}
      </Card>
    </>
  );
}
