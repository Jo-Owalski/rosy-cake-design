import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { MockNote, PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { withinServiceWindow } from "@/lib/services/conversations";
import { cn } from "@/lib/utils";
import { ownerReplyAction, takeoverAction } from "../../_actions/customers";

export const metadata = { title: "Conversation" };
const ORIGIN = { customer: "Customer", assistant: "Assistant", owner_app: "You (WhatsApp app)", owner_dashboard: "You (dashboard)", system: "System" } as const;

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await readAdmin((s) => {
    const c = s.conversations.find((x) => x.id === id);
    if (!c) return null;
    return { c, contact: s.contacts.find((x) => x.id === c.contactId), messages: s.messages.filter((m) => m.conversationId === id), orders: s.orders.filter((o) => o.contactId === c.contactId), template: s.settings.whatsappTemplates.orderUpdate, killSwitch: !s.settings.whatsappAutoReplyEnabled || !s.settings.ai.enabled };
  });
  if (!d) notFound();
  const open = withinServiceWindow(d.c);
  return (
    <>
      <PageHeader title={d.contact?.name ?? "Conversation"} description={d.contact?.phoneE164 ?? undefined}>
        <div className="flex items-center gap-2">
          <StatusBadge status={d.c.mode} />
          <form action={takeoverAction.bind(null, d.c.id, d.c.mode === "auto" ? "human" : "auto")}>
            <Button size="sm" variant={d.c.mode === "auto" ? "default" : "outline"}>{d.c.mode === "auto" ? "Take over" : "Hand back to assistant"}</Button>
          </form>
        </div>
      </PageHeader>
      {d.c.takeoverReason && <p className="mb-4 text-sm text-muted-foreground">Paused: {d.c.takeoverReason}</p>}
      {d.killSwitch && <div className="mb-4"><MockNote>Automatic replies are switched off in Settings, so the assistant will not answer anyone right now.</MockNote></div>}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardContent>
            <ol className="grid gap-3" aria-label="Messages">
              {d.messages.map((m) => (
                <li key={m.id} className={cn("max-w-[85%] px-3 py-2 text-sm", m.direction === "in" ? "justify-self-start bg-ivory" : m.origin === "assistant" ? "justify-self-end bg-sage-soft" : "justify-self-end bg-shell")}>
                  <p className="whitespace-pre-line">{m.body}</p>
                  {m.mediaKeys.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{m.mediaKeys.length} attachment(s), saved to the related request</p>}
                  <p className="mt-1 text-[11px] text-muted-foreground">{ORIGIN[m.origin]} · {new Date(m.createdAt).toLocaleString("en-CA", { timeZone: "America/Edmonton", dateStyle: "short", timeStyle: "short" })}{m.direction === "out" ? ` · ${m.status}` : ""}</p>
                </li>
              ))}
            </ol>
            <form action={ownerReplyAction.bind(null, d.c.id)} className="mt-6 grid gap-2 border-t border-line pt-4">
              <Textarea name="body" required maxLength={2000} placeholder={open ? "Write a reply…" : `Window closed: this will be sent with your “${d.template}” template.`} aria-label="Reply" />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Replying here takes over the conversation (the assistant stops).</p>
                <Button size="sm">Send</Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader><CardTitle>Orders</CardTitle></CardHeader>
          <CardContent>
            {d.orders.length ? <ul className="text-sm">{d.orders.map((o) => <li key={o.id}><Link className="underline" href={`/admin/orders/${o.id}`}>{o.number}</Link> · <StatusBadge status={o.status} /></li>)}</ul> : <p className="text-sm text-muted-foreground">No orders yet.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
