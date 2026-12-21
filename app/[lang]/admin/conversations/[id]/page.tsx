import { SubmitButton } from "@/components/admin/fields";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { MockNote, PageHeader, StatusBadge } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { withinServiceWindow } from "@/lib/services/conversations";
import { cn } from "@/lib/utils";
import { ownerReplyAction, takeoverAction } from "../../_actions/customers";
import { localeHref } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { localeTag } from "@/lib/i18n/config";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).conversations.meta };
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const L = await localeHref();
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.conversations;
  const { id } = await params;
  const d = await readAdminScope({ conversationIds: [id], contactOrders: true }, (s) => {
    const c = s.conversations.find((x) => x.id === id);
    if (!c) return null;
    return { c, contact: s.contacts.find((x) => x.id === c.contactId), messages: s.messages.filter((m) => m.conversationId === id), orders: s.orders.filter((o) => o.contactId === c.contactId), template: s.settings.whatsappTemplates.orderUpdate, killSwitch: !s.settings.whatsappAutoReplyEnabled || !s.settings.ai.enabled };
  });
  if (!d) notFound();
  const open = withinServiceWindow(d.c);
  return (
    <>
      <PageHeader title={d.contact?.name ?? t.meta} description={[d.contact?.phoneE164, fmt(t.language, { language: a.languages[d.contact?.preferredLocale ?? "en"] })].filter(Boolean).join(" · ")}>
        <div className="flex items-center gap-2">
          <StatusBadge status={d.c.mode} />
          <form action={takeoverAction.bind(null, d.c.id, d.c.mode === "auto" ? "human" : "auto")}>
            <SubmitButton size="sm" variant={d.c.mode === "auto" ? "default" : "outline"}>{d.c.mode === "auto" ? t.takeOver : t.handBack}</SubmitButton>
          </form>
        </div>
      </PageHeader>
      {d.c.takeoverReason && <p className="mb-4 text-sm text-muted-foreground">{fmt(t.paused, { reason: d.c.takeoverReason })}</p>}
      {d.killSwitch && <div className="mb-4"><MockNote>{t.killSwitch}</MockNote></div>}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardContent>
            <ol className="grid gap-3" aria-label={t.messages}>
              {d.messages.map((m) => (
                <li key={m.id} className={cn("max-w-[85%] px-3 py-2 text-sm", m.direction === "in" ? "justify-self-start bg-ivory" : m.origin === "assistant" ? "justify-self-end bg-sage-soft" : "justify-self-end bg-shell")}>
                  <p className="whitespace-pre-line">{m.body}</p>
                  {m.mediaKeys.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{fmt(t.attachments, { n: m.mediaKeys.length })}</p>}
                  <p className="mt-1 text-[11px] text-muted-foreground">{t.origin[m.origin]} · {new Date(m.createdAt).toLocaleString(localeTag[locale], { timeZone: "America/Edmonton", dateStyle: "short", timeStyle: "short" })}{m.direction === "out" ? ` · ${m.status}` : ""}</p>
                </li>
              ))}
            </ol>
            <form action={ownerReplyAction.bind(null, d.c.id)} className="mt-6 grid gap-2 border-t border-line pt-4">
              <Textarea name="body" required maxLength={2000} placeholder={open ? t.writeReply : fmt(t.windowClosed, { template: d.template })} aria-label={t.reply} />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">{t.replyNote}</p>
                <SubmitButton size="sm">{t.send}</SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader><CardTitle>{t.orders}</CardTitle></CardHeader>
          <CardContent>
            {d.orders.length ? <ul className="text-sm">{d.orders.map((o) => <li key={o.id}><Link className="underline" href={L(`/admin/orders/${o.id}`)}>{o.number}</Link> · <StatusBadge status={o.status} /></li>)}</ul> : <p className="text-sm text-muted-foreground">{t.noOrders}</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
