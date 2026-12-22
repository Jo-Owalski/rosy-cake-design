import "server-only";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { env } from "@/lib/config/env";
import { storeFor } from "@/lib/db/repos";
import type { DbState, PushSubscriptionRecord } from "@/lib/db/types";
import { audit, DomainError, newId } from "@/lib/services/common";
import { readCredential, setCredential } from "@/lib/services/credentials";

/**
 * Owner notifications on the admin app (Web Push, web-push 4.0.0, owner approved 2026-12-22).
 * Only the owner's own devices are notified, never customers. Keys (VAPID) are generated once by
 * the app and stored encrypted; nothing is sent outside live mode.
 */
export type OwnerPush = { title: string; body: string; url: string; tag?: string };

const ENDPOINT_HOSTS = [/(^|\.)googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)wns2-[a-z0-9-]+\.notify\.windows\.com$/];

/** A subscription coming from the browser (untrusted): https push-service endpoint and its two keys. */
export function parseSubscription(raw: unknown): { endpoint: string; p256dh: string; auth: string } {
  const r = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = typeof r?.endpoint === "string" ? r.endpoint : "";
  const p256dh = typeof r?.keys?.p256dh === "string" ? r.keys.p256dh : "";
  const auth = typeof r?.keys?.auth === "string" ? r.keys.auth : "";
  let host = "";
  try {
    const u = new URL(endpoint);
    if (u.protocol === "https:") host = u.hostname;
  } catch {
    /* invalid */
  }
  if (!host || !ENDPOINT_HOSTS.some((re) => re.test(host)) || endpoint.length > 1000) throw new DomainError("This browser's notification service is not supported.");
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,64}$/.test(auth)) throw new DomainError("This browser's notification service is not supported.");
  return { endpoint, p256dh, auth };
}

/** The public key the browser needs to subscribe; generated (and stored encrypted) the first time. */
export async function vapidPublicKey(actor: string): Promise<string> {
  const master = env().ENCRYPTION_MASTER_KEY;
  if (!master) throw new DomainError("Set ENCRYPTION_MASTER_KEY in the deployment environment first.");
  const store = await storeFor({ credentials: true });
  const existing = store.read((s) => readCredential(s, "VAPID_PUBLIC_KEY", master));
  if (existing && store.read((s) => readCredential(s, "VAPID_PRIVATE_KEY", master))) return existing;
  const keys = generateVAPIDKeys();
  await store.tx((s) => {
    setCredential(s, "webpush", "VAPID_PUBLIC_KEY", keys.publicKey, master, actor);
    setCredential(s, "webpush", "VAPID_PRIVATE_KEY", keys.privateKey, master, actor);
  });
  return keys.publicKey;
}

export function addSubscription(s: DbState, adminId: string, sub: { endpoint: string; p256dh: string; auth: string }, userAgent: string, now = new Date()) {
  const list = (s.pushSubscriptions ??= []);
  const existing = list.find((x) => x.endpoint === sub.endpoint);
  if (existing) Object.assign(existing, { adminId, p256dh: sub.p256dh, auth: sub.auth, failures: 0 });
  else {
    if (list.filter((x) => x.adminId === adminId).length >= 10) throw new DomainError("Up to 10 devices per admin. Turn notifications off on an old device first.");
    list.push({ id: newId("psh"), adminId, ...sub, userAgent: userAgent.slice(0, 200), createdAt: now.toISOString(), lastSuccessAt: null, failures: 0 });
  }
  audit(s, adminId, "push.subscribe", "device", {});
}

export function removeSubscription(s: DbState, adminId: string, endpoint: string) {
  const before = (s.pushSubscriptions ?? []).length;
  s.pushSubscriptions = (s.pushSubscriptions ?? []).filter((x) => !(x.endpoint === endpoint && x.adminId === adminId));
  if (s.pushSubscriptions.length !== before) audit(s, adminId, "push.unsubscribe", "device", {});
}

type Sender = (sub: PushSubscriptionRecord, payload: string, vapid: { subject: string; publicKey: string; privateKey: string }) => Promise<void>;
const webPushSender: Sender = async (sub, payload, vapid) => {
  await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { vapidDetails: vapid, TTL: 6 * 3600, urgency: "high", timeout: 10_000 });
};

/**
 * Sends one notification to every subscribed owner device. Expired devices (404/410) are removed;
 * other failures are counted and never block the order that triggered them.
 */
export async function notifyOwnerDevices(msg: OwnerPush, opts: { send?: Sender; force?: boolean } = {}) {
  if (env().APP_MODE !== "live" && !opts.force) return { sent: 0, skipped: "mock mode" as const };
  const master = env().ENCRYPTION_MASTER_KEY;
  if (!master) return { sent: 0, skipped: "no master key" as const };
  const store = await storeFor({ credentials: true, pushSubscriptions: true });
  const { subs, pub, priv, email } = store.read((s) => ({
    subs: s.pushSubscriptions ?? [],
    pub: readCredential(s, "VAPID_PUBLIC_KEY", master),
    priv: readCredential(s, "VAPID_PRIVATE_KEY", master),
    email: s.settings.contactEmail,
  }));
  if (!subs.length || !pub || !priv) return { sent: 0, skipped: "no devices" as const };
  const vapid = { subject: `mailto:${email || "hello@rosycake.com"}`, publicKey: pub, privateKey: priv };
  const payload = JSON.stringify({ title: msg.title.slice(0, 80), body: msg.body.slice(0, 200), url: msg.url.startsWith("/") ? msg.url : "/admin", tag: msg.tag });
  const send = opts.send ?? webPushSender;
  const results = await Promise.all(subs.map(async (sub) => {
    try {
      await send(sub, payload, vapid);
      return { id: sub.id, ok: true as const };
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      return { id: sub.id, ok: false as const, gone: code === 404 || code === 410 };
    }
  }));
  const now = new Date().toISOString();
  await store.tx((s) => applyDeliveryResults(s, results, now));
  return { sent: results.filter((r) => r.ok).length };
}

/** Records each device's result: success resets failures; gone (404/410) or 5 failures in a row removes it. */
export function applyDeliveryResults(s: DbState, results: { id: string; ok: boolean; gone?: boolean }[], now: string) {
  for (const r of results) {
    const sub = (s.pushSubscriptions ?? []).find((x) => x.id === r.id);
    if (!sub) continue;
    if (r.ok) Object.assign(sub, { lastSuccessAt: now, failures: 0 });
    else sub.failures += 1;
  }
  s.pushSubscriptions = (s.pushSubscriptions ?? []).filter((x) => !results.some((r) => r.id === x.id && !r.ok && (r.gone || x.failures >= 5)));
}
