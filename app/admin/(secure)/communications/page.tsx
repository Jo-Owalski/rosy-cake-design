import { readState } from "@/lib/data";
import { Card, Empty, PageTitle } from "@/components/admin";

export const metadata = { title: "Communications" };

export default async function Communications() {
  const outbox = await readState((s) => [...s.outbox].reverse().slice(0, 50));
  return (
    <>
      <PageTitle title="Communications" />
      <Card title="Outbox (mock — nothing leaves the app)">
        {outbox.length ? (
          <ul className="divide-y divide-line text-sm">{outbox.map((m) => <li key={m.id} className="py-2"><span className="text-xs text-muted">{m.createdAt.slice(0, 16).replace("T", " ")} · {m.channel} · {m.purpose} · to {m.to}</span><p className="font-medium">{m.subject}</p><p className="text-muted">{m.body}</p></li>)}</ul>
        ) : <Empty>No messages yet. Reminders appear here when the cron job runs.</Empty>}
      </Card>
      <p className="mt-6 text-sm text-muted">Campaigns (segments, AI-assisted drafts, preview, test send, consent re-check per recipient) are phase 5. WhatsApp via Meta Cloud API is phase 4 — the owner keeps replying from the WhatsApp Business app.</p>
    </>
  );
}
