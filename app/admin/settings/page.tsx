import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiPlayground } from "@/components/admin/ai-playground";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { MockNote, PageHeader, selectClass } from "@/components/admin/ui";
import { readAdmin } from "@/lib/admin/run";
import { assistantModels } from "@/lib/ai/models";
import { env } from "@/lib/config/env";
import { CREDENTIAL_FIELDS } from "@/lib/services/credentials";
import { providerModes } from "@/lib/providers";
import type { NotificationEvent } from "@/lib/db/types";
import {
  resetDemoAction, saveAiAction, saveBrandAction, saveBusinessAction, saveCredentialAction, saveNotificationsAction, saveOrdersAction, testConnectionAction,
} from "../_actions/settings";

export const metadata = { title: "Settings" };

const TABS = ["business", "orders", "brand", "notifications", "ai", "integrations"] as const;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const EVENTS: [NotificationEvent, string][] = [
  ["orderReceived", "Order received (to customer)"], ["quoteSent", "Quote ready (to customer)"], ["paymentReceived", "Payment received (to customer)"],
  ["orderReady", "Order ready (to customer)"], ["paymentReminder", "Payment reminders (to customer)"], ["ownerNewRequest", "New request (to you)"],
];
const PROVIDER_LABEL = { stripe: "Stripe (card payments)", resend: "Resend (email)", meta: "Meta WhatsApp Cloud API", ai_gateway: "Vercel AI Gateway (assistant models)" } as const;

function F({ id, label, children, className }: { id: string; label: string; children: React.ReactNode; className?: string }) {
  return <div className={`grid gap-2 ${className ?? ""}`}><Label htmlFor={id}>{label}</Label>{children}</div>;
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { s, creds } = await readAdmin((st) => ({ s: st.settings, creds: st.credentials.map((c) => ({ provider: c.provider, name: c.name, last4: c.last4, rotatedAt: c.rotatedAt })) }));
  const modes = providerModes();
  const active = TABS.includes(tab as (typeof TABS)[number]) ? tab! : "business";
  const masterKeySet = Boolean(env().ENCRYPTION_MASTER_KEY);
  return (
    <>
      <PageHeader title="Settings" description="Business rules live here, not in code. Changes apply to new orders, quotes and messages." />
      <Tabs defaultValue={active}>
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="business">Business</TabsTrigger><TabsTrigger value="orders">Orders & payments</TabsTrigger><TabsTrigger value="brand">Brand</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger><TabsTrigger value="ai">AI assistant</TabsTrigger><TabsTrigger value="integrations">Integrations</TabsTrigger>
        </TabsList>

        <TabsContent value="business" className="mt-4">
          <Card><CardContent>
            <form action={saveBusinessAction} className="grid gap-4 md:grid-cols-2">
              <F id="name" label="Business name"><Input id="name" name="name" defaultValue={s.brand.name} /></F>
              <F id="tagline" label="Tagline"><Input id="tagline" name="tagline" defaultValue={s.brand.tagline} /></F>
              <F id="heroEyebrow" label="Home: small heading"><Input id="heroEyebrow" name="heroEyebrow" defaultValue={s.hero.eyebrow} /></F>
              <F id="heroTitle" label="Home: headline"><Input id="heroTitle" name="heroTitle" defaultValue={s.hero.title} /></F>
              <F id="heroBody" label="Home: intro" className="md:col-span-2"><Textarea id="heroBody" name="heroBody" defaultValue={s.hero.body} /></F>
              <F id="contactEmail" label="Contact email"><Input id="contactEmail" name="contactEmail" type="email" defaultValue={s.contactEmail} /></F>
              <F id="contactPhone" label="Phone / WhatsApp"><Input id="contactPhone" name="contactPhone" defaultValue={s.contactPhone} /></F>
              <F id="address" label="Pickup address"><Input id="address" name="address" defaultValue={s.address} /></F>
              <F id="serviceArea" label="Delivery area"><Input id="serviceArea" name="serviceArea" defaultValue={s.serviceArea} /></F>
              <F id="openingHours" label="Opening hours (Day | hours, one per line)"><Textarea id="openingHours" name="openingHours" defaultValue={s.openingHours.map((h) => `${h.day} | ${h.hours}`).join("\n")} /></F>
              <F id="policies" label="Policies (title on first line, separate with ---)"><Textarea id="policies" name="policies" className="min-h-40" defaultValue={s.policies.map((p) => `${p.title}\n${p.body}`).join("\n---\n")} /></F>
              <div><Button>Save business details</Button></div>
            </form>
            {env().APP_MODE === "mock" && (
              <div className="mt-6 border-t border-line pt-4">
                <ConfirmForm action={resetDemoAction} trigger="Reset demo data" triggerVariant="ghost" title="Reset all demo data?" description="Mock mode only. Replaces every order, contact and setting in the local demo store with the seed data." confirmLabel="Reset" destructive />
              </div>
            )}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="orders" className="mt-4">
          <Card><CardContent>
            <form action={saveOrdersAction} className="grid gap-4 md:grid-cols-3">
              <F id="defaultLeadTimeDays" label="Default notice (days)"><Input id="defaultLeadTimeDays" name="defaultLeadTimeDays" type="number" defaultValue={s.defaultLeadTimeDays} /></F>
              <F id="maxDaysAhead" label="Book up to (days ahead)"><Input id="maxDaysAhead" name="maxDaysAhead" type="number" defaultValue={s.maxDaysAhead} /></F>
              <F id="dailyCapacity" label="Daily capacity (units)"><Input id="dailyCapacity" name="dailyCapacity" type="number" defaultValue={s.dailyCapacity} /></F>
              <F id="holdMinutes" label="Unpaid hold (minutes)"><Input id="holdMinutes" name="holdMinutes" type="number" defaultValue={s.holdMinutes} /></F>
              <fieldset className="grid gap-2 md:col-span-2"><legend className="mb-2 text-sm font-medium">Closed days</legend>
                <div className="flex flex-wrap gap-3 text-sm">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-1"><input type="checkbox" name="closedWeekdays" value={i} defaultChecked={s.closedWeekdays.includes(i)} />{d}</label>)}</div>
              </fieldset>
              <F id="blockedDates" label="Blocked dates (YYYY-MM-DD)" className="md:col-span-3"><Input id="blockedDates" name="blockedDates" defaultValue={s.blockedDates.join(", ")} /></F>
              <F id="depositPct" label="Default deposit %"><Input id="depositPct" name="depositPct" type="number" step="0.01" defaultValue={s.defaultDepositBps / 100} /></F>
              <F id="depositDueDaysAfterAcceptance" label="Deposit due (days after quote accepted)"><Input id="depositDueDaysAfterAcceptance" name="depositDueDaysAfterAcceptance" type="number" defaultValue={s.depositDueDaysAfterAcceptance} /></F>
              <F id="balanceDueDaysBefore" label="Balance due (days before event)"><Input id="balanceDueDaysBefore" name="balanceDueDaysBefore" type="number" defaultValue={s.balanceDueDaysBefore} /></F>
              <F id="quoteValidityDays" label="Quotes valid for (days)"><Input id="quoteValidityDays" name="quoteValidityDays" type="number" defaultValue={s.quoteValidityDays} /></F>
              <F id="reminderOffsets" label="Reminder days before due date"><Input id="reminderOffsets" name="reminderOffsets" defaultValue={s.reminderOffsetsDays.join(", ")} /></F>
              <F id="interacEmail" label="Interac e-Transfer email"><Input id="interacEmail" name="interacEmail" type="email" defaultValue={s.interacEmail} /></F>
              <F id="taxLabel" label="Tax label"><Input id="taxLabel" name="taxLabel" defaultValue={s.taxLabel} /></F>
              <F id="taxPct" label="Tax rate %"><Input id="taxPct" name="taxPct" type="number" step="0.01" defaultValue={s.taxBps / 100} /></F>
              <F id="deliveryFee" label="Delivery fee ($)"><Input id="deliveryFee" name="deliveryFee" defaultValue={(s.deliveryFeeCents / 100).toFixed(2)} /></F>
              <div className="flex flex-col gap-2 text-sm md:col-span-3">
                <label className="flex items-center gap-2"><input type="checkbox" name="deliveryEnabled" defaultChecked={s.deliveryEnabled} />Offer delivery</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="taxValidated" defaultChecked={s.taxValidated} />My accountant has confirmed the tax label and rate above</label>
              </div>
              {!s.taxValidated && <div className="md:col-span-3"><MockNote>Tax is not confirmed yet. The demo uses GST 5% as a placeholder; it is not tax advice. Documents carry a review note until you confirm.</MockNote></div>}
              <div><Button>Save order & payment rules</Button></div>
            </form>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="brand" className="mt-4">
          <Card><CardHeader><CardTitle>Colours</CardTitle><CardDescription>Derived from the logo. Pink (rose) is the signature accent; ivory, chocolate and sage carry most surfaces.</CardDescription></CardHeader><CardContent>
            <form action={saveBrandAction} className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              {(Object.entries(s.brand.colors) as [string, string][]).map(([k, v]) => (
                <F key={k} id={k} label={k}><div className="flex items-center gap-2"><input type="color" id={k} name={k} defaultValue={v} className="h-9 w-12 cursor-pointer border border-line" /><span className="font-mono text-xs">{v}</span></div></F>
              ))}
              <div className="sm:col-span-2 md:col-span-4"><Button>Save colours</Button></div>
            </form>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4">
          <Card><CardContent>
            <form action={saveNotificationsAction} className="grid gap-5">
              <table className="w-full max-w-xl text-sm">
                <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-normal">Event</th><th className="py-1 font-normal">Email</th><th className="py-1 font-normal">WhatsApp</th></tr></thead>
                <tbody>{EVENTS.map(([e, label]) => <tr key={e}><td className="py-1.5">{label}</td><td><input type="checkbox" name={`${e}_email`} defaultChecked={s.notifications[e]?.email} aria-label={`${label} by email`} /></td><td><input type="checkbox" name={`${e}_whatsapp`} defaultChecked={s.notifications[e]?.whatsapp} aria-label={`${label} by WhatsApp`} /></td></tr>)}</tbody>
              </table>
              <fieldset className="flex gap-4 text-sm"><legend className="mb-2 font-medium">Payment reminder channels</legend>
                <label className="flex items-center gap-2"><input type="checkbox" name="reminder_email" defaultChecked={s.reminderChannels.includes("email")} />Email</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="reminder_whatsapp" defaultChecked={s.reminderChannels.includes("whatsapp")} />WhatsApp (approved template)</label>
              </fieldset>
              <div className="grid gap-4 md:grid-cols-2">
                <F id="ownerNotifyEmail" label="Your notification email"><Input id="ownerNotifyEmail" name="ownerNotifyEmail" type="email" defaultValue={s.ownerNotifyEmail} /></F>
                <F id="googleReviewUrl" label="Google review link (optional)"><Input id="googleReviewUrl" name="googleReviewUrl" defaultValue={s.googleReviewUrl} /></F>
                <F id="paymentReminder" label="WhatsApp template: payment reminder (utility)"><Input id="paymentReminder" name="paymentReminder" defaultValue={s.whatsappTemplates.paymentReminder} /></F>
                <F id="orderUpdate" label="WhatsApp template: order update (utility)"><Input id="orderUpdate" name="orderUpdate" defaultValue={s.whatsappTemplates.orderUpdate} /></F>
                <F id="marketing" label="WhatsApp template: marketing"><Input id="marketing" name="marketing" defaultValue={s.whatsappTemplates.marketing} /></F>
              </div>
              <MockNote>Template names must match templates approved in your Meta WhatsApp Manager. Customers who reply STOP are suppressed automatically.</MockNote>
              <div><Button>Save notifications</Button></div>
            </form>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="ai" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>Assistant</CardTitle><CardDescription>It answers WhatsApp messages only in Auto mode. It cannot set prices, confirm payments or change orders; those stay with you and the app.</CardDescription></CardHeader><CardContent>
            <form action={saveAiAction} className="grid gap-4">
              <F id="model" label="Model"><select id="model" name="model" defaultValue={s.ai.model} className={selectClass}>{assistantModels.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.description}</option>)}</select></F>
              <F id="instructions" label="Instructions (tone, what to ask, when to hand over)"><Textarea id="instructions" name="instructions" className="min-h-32" defaultValue={s.ai.instructions} /></F>
              <F id="businessFacts" label="Business facts it may quote (FAQ, policies)"><Textarea id="businessFacts" name="businessFacts" className="min-h-32" defaultValue={s.ai.businessFacts} /></F>
              <div className="grid grid-cols-2 gap-3">
                <F id="maxStepsPerReply" label="Max tool steps per reply"><Input id="maxStepsPerReply" name="maxStepsPerReply" type="number" min={1} max={8} defaultValue={s.ai.maxStepsPerReply} /></F>
                <F id="maxRepliesPerConversationPerDay" label="Max replies per chat per day"><Input id="maxRepliesPerConversationPerDay" name="maxRepliesPerConversationPerDay" type="number" min={1} max={200} defaultValue={s.ai.maxRepliesPerConversationPerDay} /></F>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={s.ai.enabled} />Assistant enabled</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="whatsappAutoReplyEnabled" defaultChecked={s.whatsappAutoReplyEnabled} />Automatic WhatsApp replies (master switch)</label>
              <p className="text-xs text-muted-foreground">Prices come from the catalogue tool, never from these texts. Live models need an AI Gateway key under Integrations (currently: {modes.ai}).</p>
              <div><Button>Save assistant</Button></div>
            </form>
          </CardContent></Card>
          <Card className="self-start"><CardHeader><CardTitle>Try it</CardTitle></CardHeader><CardContent><AiPlayground /></CardContent></Card>
        </TabsContent>

        <TabsContent value="integrations" className="mt-4 grid gap-4">
          <MockNote>Mode: {env().APP_MODE}. Real sends and charges only happen when APP_MODE=live and LIVE_SENDS_ENABLED=true and credentials are present. “Test connection” is read-only. Values are encrypted with ENCRYPTION_MASTER_KEY{masterKeySet ? "" : " (not set: saving is disabled; environment variables are used instead)"}.</MockNote>
          {(Object.keys(CREDENTIAL_FIELDS) as (keyof typeof CREDENTIAL_FIELDS)[]).map((p) => (
            <Card key={p}>
              <CardHeader><CardTitle>{PROVIDER_LABEL[p]}</CardTitle><CardDescription>Status: {p === "stripe" ? modes.stripe : p === "resend" ? modes.resend : p === "meta" ? modes.meta : modes.ai}</CardDescription></CardHeader>
              <CardContent className="grid gap-3">
                <form action={saveCredentialAction.bind(null, p)} className="grid gap-3 md:grid-cols-2">
                  {CREDENTIAL_FIELDS[p].map((n) => {
                    const c = creds.find((x) => x.name === n);
                    return <F key={n} id={n} label={n}><Input id={n} name={n} type="password" autoComplete="off" placeholder={c ? `saved ${c.last4} · ${c.rotatedAt.slice(0, 10)}` : "not saved here"} disabled={!masterKeySet} /></F>;
                  })}
                  <div className="flex gap-2 md:col-span-2"><Button size="sm" disabled={!masterKeySet}>Save encrypted</Button></div>
                </form>
                <form action={testConnectionAction.bind(null, p)}><Button size="sm" variant="outline">Test connection</Button></form>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </>
  );
}
