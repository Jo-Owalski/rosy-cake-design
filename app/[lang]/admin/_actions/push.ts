"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { storeFor } from "@/lib/db/repos";
import { DomainError } from "@/lib/services/common";
import { addSubscription, notifyOwnerDevices, parseSubscription, removeSubscription, vapidPublicKey } from "@/lib/notify/push";
import { rateLimit } from "@/lib/rate-limit";
import { requestLocale } from "@/lib/i18n/server";
import { translateAdmin } from "@/lib/i18n/admin-messages";

type Result = { ok: true; publicKey?: string; sent?: number } | { ok: false; error: string };
const fail = async (e: unknown): Promise<Result> => {
  if (e instanceof DomainError) return { ok: false, error: translateAdmin(e.message, await requestLocale()) };
  throw e;
};

/** The key the browser needs before it can subscribe this device. */
export async function pushKeyAction(): Promise<Result> {
  const actor = await requireAdmin();
  try {
    return { ok: true, publicKey: await vapidPublicKey(actor) };
  } catch (e) {
    return fail(e);
  }
}

/** Saves this device's subscription (owner devices only; the browser's data is validated). */
export async function subscribePushAction(subscription: unknown, userAgent: string): Promise<Result> {
  const actor = await requireAdmin();
  try {
    if (!rateLimit(`push-sub:${actor}`, 10, 10 * 60_000)) throw new DomainError("Too many attempts. Please wait a few minutes.");
    const sub = parseSubscription(subscription);
    await (await storeFor({ pushSubscriptions: true })).tx((s) => addSubscription(s, actor, sub, String(userAgent ?? "")));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function unsubscribePushAction(endpoint: string): Promise<Result> {
  const actor = await requireAdmin();
  await (await storeFor({ pushSubscriptions: true })).tx((s) => removeSubscription(s, actor, String(endpoint ?? "")));
  return { ok: true };
}

/** One test notification to the owner's own devices. */
export async function testPushAction(): Promise<Result> {
  const actor = await requireAdmin();
  try {
    if (!rateLimit(`push-test:${actor}`, 3, 10 * 60_000)) throw new DomainError("Too many attempts. Please wait a few minutes.");
    const locale = await requestLocale();
    const r = await notifyOwnerDevices(
      { title: "Rosy Cake Design", body: locale === "fr" ? "Les notifications fonctionnent sur cet appareil." : "Notifications work on this device.", url: `/${locale}/admin`, tag: "test" },
      { force: true },
    );
    return { ok: true, sent: r.sent };
  } catch (e) {
    return fail(e);
  }
}
