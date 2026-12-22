import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiPlaygroundLazy as AiPlayground } from "@/components/admin/ai-playground-lazy";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { PhoneInput } from "@/components/forms/phone-input";
import { FormActions, MoneyInput, PercentInput, SubmitButton, SwitchField } from "@/components/admin/fields";
import { MockNote, PageHeader, selectClass } from "@/components/admin/ui";
import { readAdminScope } from "@/lib/admin/run";
import { assistantModels } from "@/lib/ai/models";
import { env } from "@/lib/config/env";
import { CREDENTIAL_FIELDS, PUBLIC_CREDENTIAL_FIELDS } from "@/lib/services/credentials";
import { credential, META_GRAPH_VERSION, providerModes } from "@/lib/providers";
import { WhatsAppConnect } from "@/components/admin/whatsapp-connect";
import { PushToggle } from "@/components/admin/push-toggle";
import type { NotificationEvent, WhatsAppConnection } from "@/lib/db/types";
import {
  resetDemoAction, saveAiAction, saveBrandAction, saveBusinessAction, saveCredentialAction, saveNotificationsAction, saveOrdersAction, testConnectionAction, sendTestEmailAction, connectWhatsAppAction, syncWhatsAppAction } from "../_actions/settings";
import { fmt } from "@/lib/i18n/format";
import { SOCIAL_LABELS, SOCIAL_NETWORKS } from "@/lib/domain/social";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { withLocale } from "@/lib/i18n/config";
import Link from "next/link";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).settings.title };
}

const TABS = ["business", "orders", "brand", "notifications", "ai", "integrations"] as const;
const EVENTS: NotificationEvent[] = ["orderReceived", "quoteSent", "paymentReceived", "orderReady", "paymentReminder", "ownerNewRequest"];

function F({ id, label, children, className }: { id: string; label: string; children: React.ReactNode; className?: string }) {
  return <div className={`grid min-w-0 gap-2 ${className ?? ""}`}><Label htmlFor={id}>{label}</Label>{children}</div>;
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { s, creds } = await readAdminScope({ credentials: true }, (st) => ({ s: st.settings, creds: st.credentials.map((c) => ({ provider: c.provider, name: c.name, last4: c.last4, rotatedAt: c.rotatedAt })) }));
  const modes = await providerModes();
  // Non-secret settings (sender address, phone number id…) are shown as they are, not masked.
  const metaSecretSet = Boolean(await credential("META_APP_SECRET"));
  const publicValues = Object.fromEntries(await Promise.all(PUBLIC_CREDENTIAL_FIELDS.map(async (n) => [n, (await credential(n)) ?? ""] as const)));
  const active = TABS.includes(tab as (typeof TABS)[number]) ? tab! : "business";
  const masterKeySet = Boolean(env().ENCRYPTION_MASTER_KEY);
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.settings;
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <Tabs defaultValue={active}>
        <TabsList className="flex h-auto flex-wrap">
          {TABS.map((k) => <TabsTrigger key={k} value={k}>{t.tabs[k]}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="business" className="mt-4">
          <Card><CardContent>
            <form action={saveBusinessAction} className="grid gap-4 md:grid-cols-2">
              <F id="name" label={t.name}><Input id="name" name="name" defaultValue={s.brand.name} /></F>
              <F id="tagline" label={t.tagline}><Input id="tagline" name="tagline" defaultValue={s.brand.tagline} /></F>
              <F id="heroEyebrow" label={t.heroEyebrow}><Input id="heroEyebrow" name="heroEyebrow" defaultValue={s.hero.eyebrow} /></F>
              <F id="heroTitle" label={t.heroTitle}><Input id="heroTitle" name="heroTitle" defaultValue={s.hero.title} /></F>
              <F id="heroBody" label={t.heroBody} className="md:col-span-2"><Textarea id="heroBody" name="heroBody" defaultValue={s.hero.body} /></F>
              <F id="contactEmail" label={t.contactEmail}><Input id="contactEmail" name="contactEmail" type="email" defaultValue={s.contactEmail} /></F>
              <F id="contactPhone" label={t.phone}><PhoneInput id="contactPhone" name="contactPhone" required defaultValue={s.contactPhone} prefixLabel={a.common.phonePrefix} /></F>
              <F id="whatsappBusiness" label={t.whatsappBusiness}><PhoneInput id="whatsappBusiness" name="whatsappBusiness" defaultValue={s.whatsappBusinessE164 ?? ""} prefixLabel={a.common.phonePrefix} aria-describedby="whatsappBusiness-hint" /><p id="whatsappBusiness-hint" className="text-xs text-muted-foreground">{t.whatsappBusinessHint}</p></F>
              {SOCIAL_NETWORKS.map((n) => <F key={n} id={`social_${n}`} label={SOCIAL_LABELS[n]}><Input id={`social_${n}`} name={`social_${n}`} type="url" inputMode="url" defaultValue={s.social?.[n] ?? ""} placeholder={t.socialPlaceholder} /></F>)}
              <F id="address" label={t.address}><Input id="address" name="address" defaultValue={s.address} /></F>
              <F id="serviceArea" label={t.serviceArea}><Input id="serviceArea" name="serviceArea" defaultValue={s.serviceArea} /></F>
              <F id="openingHours" label={t.hours}><Textarea id="openingHours" name="openingHours" defaultValue={s.openingHours.map((h) => `${h.day} | ${h.hours}`).join("\n")} /></F>
              <F id="policies" label={t.policies}><Textarea id="policies" name="policies" className="min-h-40" defaultValue={s.policies.map((p) => `${p.title}\n${p.body}`).join("\n---\n")} /></F>
              <details className="rounded-md border border-line bg-ivory/60 p-3 md:col-span-2" open={!!s.fr?.hero}>
                <summary className="cursor-pointer text-sm font-medium">{t.french}</summary>
                <p className="mt-1 text-xs text-muted-foreground">{t.frenchHint}</p>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                  <F id="taglineFr" label={t.tagline}><Input id="taglineFr" name="taglineFr" lang="fr" defaultValue={s.fr?.tagline} /></F>
                  <F id="heroEyebrowFr" label={t.heroEyebrow}><Input id="heroEyebrowFr" name="heroEyebrowFr" lang="fr" defaultValue={s.fr?.hero?.eyebrow} /></F>
                  <F id="heroTitleFr" label={t.heroTitle}><Input id="heroTitleFr" name="heroTitleFr" lang="fr" defaultValue={s.fr?.hero?.title} /></F>
                  <F id="serviceAreaFr" label={t.serviceArea}><Input id="serviceAreaFr" name="serviceAreaFr" lang="fr" defaultValue={s.fr?.serviceArea} /></F>
                  <F id="heroBodyFr" label={t.heroBody} className="md:col-span-2"><Textarea id="heroBodyFr" name="heroBodyFr" lang="fr" defaultValue={s.fr?.hero?.body} /></F>
                  <F id="openingHoursFr" label={t.hours}><Textarea id="openingHoursFr" name="openingHoursFr" lang="fr" defaultValue={s.fr?.openingHours?.map((h) => `${h.day} | ${h.hours}`).join("\n")} /></F>
                  <F id="policiesFr" label={t.policies}><Textarea id="policiesFr" name="policiesFr" lang="fr" className="min-h-40" defaultValue={s.fr?.policies?.map((p) => `${p.title}\n${p.body}`).join("\n---\n")} /></F>
                </div>
              </details>
              <FormActions><SubmitButton>{t.saveBusiness}</SubmitButton></FormActions>
            </form>
            {env().APP_MODE === "mock" && (
              <div className="mt-6 border-t border-line pt-4">
                <ConfirmForm action={resetDemoAction} trigger={t.reset} triggerVariant="ghost" title={t.resetTitle} description={t.resetDescription} confirmLabel={t.resetConfirm} cancelLabel={a.common.cancel} destructive />
              </div>
            )}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="orders" className="mt-4">
          <Card><CardContent>
            <form action={saveOrdersAction} className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <F id="defaultLeadTimeDays" label={t.lead}><Input id="defaultLeadTimeDays" name="defaultLeadTimeDays" type="number" defaultValue={s.defaultLeadTimeDays} /></F>
              <F id="maxDaysAhead" label={t.ahead}><Input id="maxDaysAhead" name="maxDaysAhead" type="number" defaultValue={s.maxDaysAhead} /></F>
              <F id="dailyCapacity" label={t.capacity}><Input id="dailyCapacity" name="dailyCapacity" type="number" defaultValue={s.dailyCapacity} /></F>
              <F id="holdMinutes" label={t.hold}><Input id="holdMinutes" name="holdMinutes" type="number" defaultValue={s.holdMinutes} /></F>
              <fieldset className="grid gap-2 md:col-span-2"><legend className="mb-2 text-sm font-medium">{t.closed}</legend>
                <div className="flex flex-wrap gap-3 text-sm">{t.days.map((d, i) => <label key={d} className="flex items-center gap-1"><input type="checkbox" name="closedWeekdays" value={i} defaultChecked={s.closedWeekdays.includes(i)} />{d}</label>)}</div>
              </fieldset>
              <F id="blockedDates" label={t.blocked} className="md:col-span-3"><Input id="blockedDates" name="blockedDates" defaultValue={s.blockedDates.join(", ")} /></F>
              <F id="depositPct" label={t.depositPct}><PercentInput id="depositPct" name="depositPct" required defaultValue={s.defaultDepositBps / 100} /></F>
              <F id="depositDueDaysAfterAcceptance" label={t.depositDue}><Input id="depositDueDaysAfterAcceptance" name="depositDueDaysAfterAcceptance" type="number" defaultValue={s.depositDueDaysAfterAcceptance} /></F>
              <F id="balanceDueDaysBefore" label={t.balanceDue}><Input id="balanceDueDaysBefore" name="balanceDueDaysBefore" type="number" defaultValue={s.balanceDueDaysBefore} /></F>
              <F id="quoteValidityDays" label={t.quoteValid}><Input id="quoteValidityDays" name="quoteValidityDays" type="number" defaultValue={s.quoteValidityDays} /></F>
              <F id="reminderOffsets" label={t.reminders}><Input id="reminderOffsets" name="reminderOffsets" defaultValue={s.reminderOffsetsDays.join(", ")} /></F>
              <F id="interacEmail" label={t.interac}><Input id="interacEmail" name="interacEmail" type="email" defaultValue={s.interacEmail} /></F>
              <F id="taxLabel" label={t.taxLabel}><Input id="taxLabel" name="taxLabel" defaultValue={s.taxLabel} /></F>
              <F id="taxLabelFr" label={t.taxLabelFr}><Input id="taxLabelFr" name="taxLabelFr" lang="fr" defaultValue={s.fr?.taxLabel} placeholder="TPS" /></F>
              <F id="taxPct" label={t.taxPct}><PercentInput id="taxPct" name="taxPct" required defaultValue={s.taxBps / 100} /></F>
              <F id="deliveryFee" label={t.deliveryFee}><MoneyInput id="deliveryFee" name="deliveryFee" defaultValue={(s.deliveryFeeCents / 100).toFixed(2)} /></F>
              <div className="flex flex-col gap-2 text-sm md:col-span-3">
                <SwitchField name="deliveryEnabled" label={t.offerDelivery} defaultChecked={s.deliveryEnabled} />
                <SwitchField name="taxValidated" label={t.taxConfirmed} defaultChecked={s.taxValidated} />
              </div>
              {!s.taxValidated && <div className="md:col-span-3"><MockNote>{t.taxNote}</MockNote></div>}
              <FormActions><SubmitButton>{t.saveOrders}</SubmitButton></FormActions>
            </form>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="brand" className="mt-4">
          <Card><CardHeader><CardTitle>{t.colours}</CardTitle><CardDescription>{t.coloursDescription}</CardDescription></CardHeader><CardContent>
            <form action={saveBrandAction} className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              {(Object.entries(s.brand.colors) as [string, string][]).map(([k, v]) => (
                <F key={k} id={k} label={k}><div className="flex items-center gap-2"><input type="color" id={k} name={k} defaultValue={v} className="h-9 w-12 cursor-pointer border border-line" /><span className="font-mono text-xs">{v}</span></div></F>
              ))}
              <FormActions><SubmitButton>{t.saveColours}</SubmitButton></FormActions>
            </form>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4 grid gap-4">
          <Card><CardHeader><CardTitle>{t.push.title}</CardTitle><CardDescription>{t.push.description}</CardDescription></CardHeader><CardContent>
            <PushToggle labels={t.push} />
          </CardContent></Card>
          <Card><CardContent>
            <form action={saveNotificationsAction} className="grid gap-5">
              <table className="w-full max-w-xl text-sm">
                <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-normal">{t.event}</th><th className="py-1 font-normal">{t.email}</th><th className="py-1 font-normal">WhatsApp</th></tr></thead>
                <tbody>{EVENTS.map((e) => <tr key={e}><td className="py-1.5">{t.events[e]}</td><td><input type="checkbox" name={`${e}_email`} defaultChecked={s.notifications[e]?.email} aria-label={fmt(t.byEmail, { label: t.events[e] })} /></td><td><input type="checkbox" name={`${e}_whatsapp`} defaultChecked={s.notifications[e]?.whatsapp} aria-label={fmt(t.byWhatsapp, { label: t.events[e] })} /></td></tr>)}</tbody>
              </table>
              <fieldset className="flex gap-4 text-sm"><legend className="mb-2 font-medium">{t.reminderChannels}</legend>
                <label className="flex items-center gap-2"><input type="checkbox" name="reminder_email" defaultChecked={s.reminderChannels.includes("email")} />{t.email}</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="reminder_whatsapp" defaultChecked={s.reminderChannels.includes("whatsapp")} />{t.whatsappTemplate}</label>
              </fieldset>
              <div className="grid gap-4 md:grid-cols-2">
                <F id="ownerNotifyEmail" label={t.notifyEmail}><Input id="ownerNotifyEmail" name="ownerNotifyEmail" type="email" defaultValue={s.ownerNotifyEmail} /></F>
                <F id="googleReviewUrl" label={t.review}><Input id="googleReviewUrl" name="googleReviewUrl" defaultValue={s.googleReviewUrl} /></F>
              </div>
              <p className="text-sm"><Link href={withLocale(locale, "/admin/whatsapp-templates")} className="font-medium text-rose underline">{a.templates.title}</Link> · <span className="text-muted-foreground">{t.templatesNote}</span></p>
              <FormActions><SubmitButton>{t.saveNotifications}</SubmitButton></FormActions>
            </form>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="ai" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>{t.assistant}</CardTitle><CardDescription>{t.assistantDescription}</CardDescription></CardHeader><CardContent>
            <form action={saveAiAction} className="grid gap-4">
              <F id="model" label={t.model}><select id="model" name="model" defaultValue={s.ai.model} className={selectClass}>{assistantModels.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.description}</option>)}</select></F>
              <F id="instructions" label={t.instructions}><Textarea id="instructions" name="instructions" className="min-h-32" defaultValue={s.ai.instructions} /></F>
              <F id="businessFacts" label={t.facts}><Textarea id="businessFacts" name="businessFacts" className="min-h-32" defaultValue={s.ai.businessFacts} /></F>
              <div className="grid grid-cols-2 gap-3">
                <F id="maxStepsPerReply" label={t.maxSteps}><Input id="maxStepsPerReply" name="maxStepsPerReply" type="number" min={1} max={8} defaultValue={s.ai.maxStepsPerReply} /></F>
                <F id="maxRepliesPerConversationPerDay" label={t.maxReplies}><Input id="maxRepliesPerConversationPerDay" name="maxRepliesPerConversationPerDay" type="number" min={1} max={200} defaultValue={s.ai.maxRepliesPerConversationPerDay} /></F>
              </div>
              <SwitchField name="enabled" label={t.enabled} defaultChecked={s.ai.enabled} />
              <SwitchField name="whatsappAutoReplyEnabled" label={t.autoReply} defaultChecked={s.whatsappAutoReplyEnabled} />
              <p className="text-xs text-muted-foreground">{fmt(t.aiNote, { mode: modes.ai })}</p>
              <FormActions><SubmitButton>{t.saveAssistant}</SubmitButton></FormActions>
            </form>
          </CardContent></Card>
          <Card className="self-start"><CardHeader><CardTitle>{t.tryIt}</CardTitle></CardHeader><CardContent><AiPlayground t={a.playground} /></CardContent></Card>
        </TabsContent>

        <TabsContent value="integrations" className="mt-4 grid gap-4">
          <MockNote>{fmt(t.integrationsNote, { mode: env().APP_MODE, masterKey: masterKeySet ? "" : t.masterKeyMissing })}</MockNote>
          {(Object.keys(CREDENTIAL_FIELDS) as (keyof typeof CREDENTIAL_FIELDS)[]).filter((p): p is Exclude<typeof p, "webpush"> => p !== "webpush").map((p) => (
            <Card key={p}>
              <CardHeader><CardTitle>{t.providers[p]}</CardTitle><CardDescription>{fmt(t.statusLabel, { status: p === "stripe" ? modes.stripe : p === "resend" ? modes.resend : p === "meta" ? modes.meta : modes.ai })}</CardDescription></CardHeader>
              <CardContent className="grid gap-3">
                {p === "meta" && <WhatsAppConnectionPanel w={t.whatsapp} conn={s.whatsappConnection ?? null} appId={publicValues.META_APP_ID} configId={publicValues.META_ES_CONFIG_ID} ready={metaSecretSet && masterKeySet} />}
                <form action={saveCredentialAction.bind(null, p)} className="grid gap-3 md:grid-cols-2">
                  {CREDENTIAL_FIELDS[p].map((n) => {
                    const c = creds.find((x) => x.name === n);
                    if (PUBLIC_CREDENTIAL_FIELDS.includes(n))
                      return (
                        <F key={n} id={n} label={n}>
                          <Input id={n} name={n} type="text" autoComplete="off" defaultValue={publicValues[n]} placeholder={n === "EMAIL_FROM" ? "Rosy Cake Design <bonjour@rosycake.com>" : t.notSaved} disabled={!masterKeySet} />
                          <span className="text-xs text-muted-foreground">{c ? t.sourceAdmin : publicValues[n] ? t.sourceEnv : t.sourceNone}</span>
                        </F>
                      );
                    return <F key={n} id={n} label={n}><Input id={n} name={n} type="password" autoComplete="off" placeholder={c ? fmt(t.saved, { last4: c.last4, date: c.rotatedAt.slice(0, 10) }) : t.notSaved} disabled={!masterKeySet} /></F>;
                  })}
                  <div className="flex gap-2 md:col-span-2"><SubmitButton size="sm" disabled={!masterKeySet}>{t.saveEncrypted}</SubmitButton></div>
                </form>
                <div className="flex flex-wrap gap-2">
                  <form action={testConnectionAction.bind(null, p)}><SubmitButton size="sm" variant="outline">{t.test}</SubmitButton></form>
                  {p === "resend" && <form action={sendTestEmailAction}><SubmitButton size="sm" variant="outline">{t.sendTestEmail}</SubmitButton></form>}
                </div>
                {p === "resend" && <p className="text-xs text-muted-foreground">{t.sendTestEmailHint} <Link href={withLocale(locale, "/admin/emails")} className="font-medium text-rose underline">{a.emails.open}</Link></p>}
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </>
  );
}

/** Meta allows the coexistence import within 24 h of connecting. */
function connectedWithin24h(connectedAt: string) {
  return Date.now() - Date.parse(connectedAt) < 24 * 60 * 60 * 1000;
}

/** Meta Embedded Signup: connection state, import progress, and the Connect button (live site only). */
function WhatsAppConnectionPanel({ w, conn, appId, configId, ready }: { w: AdminDictionary["settings"]["whatsapp"]; conn: WhatsAppConnection | null; appId: string; configId: string; ready: boolean }) {
    const live = env().APP_URL.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(env().APP_URL);
    const sync = (r: NonNullable<typeof conn>["contactSync"]) => (!r ? null : r.requestId ? null : r.error ? fmt(w.syncFailed, { error: r.error }) : w.syncPending);
    const within24h = conn ? connectedWithin24h(conn.connectedAt) : false;
    const needsRetry = conn?.coexistence && within24h && (!conn.contactSync?.requestId || !conn.historySync?.requestId);
    return (
      <div className="grid gap-2 rounded-md border border-dashed p-3 text-sm">
        <p className="font-medium">{w.title}</p>
        <p className="text-xs text-muted-foreground">{w.body}</p>
        {conn && (
          <div className="grid gap-1 text-xs">
            <p>{fmt(w.connected, { date: conn.connectedAt.slice(0, 10), phone: conn.displayPhoneNumber ?? conn.phoneNumberId, waba: conn.wabaId })}</p>
            <p>{conn.coexistence ? w.coexistence : w.cloudOnly}</p>
            {conn.coexistence && (
              <>
                <p>{sync(conn.contactSync) ?? fmt(w.contacts, { count: String(conn.contactsImported) })}</p>
                <p>{sync(conn.historySync) ?? (conn.history?.declined ? w.historyDeclined : fmt(w.history, { progress: String(conn.history?.progress ?? 0), count: String(conn.history?.imported ?? 0) }))}</p>
                <p className="text-muted-foreground">{w.reminder}</p>
              </>
            )}
          </div>
        )}
        {needsRetry && (
          <form action={syncWhatsAppAction} className="grid gap-1">
            <div><SubmitButton size="sm" variant="outline">{w.retrySync}</SubmitButton></div>
            <p className="text-xs text-muted-foreground">{w.retryHint}</p>
          </form>
        )}
        {!live ? (
          <p className="text-xs text-muted-foreground">{w.localOnly}</p>
        ) : !appId || !configId || !ready ? (
          <p className="text-xs text-muted-foreground">{w.needIds}</p>
        ) : (
          <WhatsAppConnect appId={appId} configId={configId} graphVersion={META_GRAPH_VERSION} action={connectWhatsAppAction} labels={{ connect: w.connect, connecting: w.connecting, cancelled: w.cancelled, failed: w.failed, loading: w.loading }} />
        )}
      </div>
    );
}
