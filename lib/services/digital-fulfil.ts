import "server-only";
import { storeFor } from "@/lib/db/repos";
import { getEmailProvider } from "@/lib/providers";
import { bookDownloadEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";
import { absolute } from "@/lib/seo";
import { notifyOwnerDevices } from "@/lib/notify/push";
import { formatMoney } from "@/lib/i18n/format";
import { applyDigitalPayment, DOWNLOAD_DAYS, MAX_DOWNLOADS } from "./digital";

/**
 * A recipe-book payment confirmed by the provider's webhook: mark it paid (idempotent), email the
 * download link (real email only when live sends are on; otherwise recorded in the outbox) and
 * notify the owner's devices.
 */
export async function fulfilBookPayment(e: { eventId: string; purchaseId: string; amountCents: number; currency: string; sessionId: string; paymentIntentId?: string | null }) {
  const store = await storeFor({ digital: true, webhookKeys: [`digital:${e.eventId}`] });
  const token = await store.tx((s) => applyDigitalPayment(s, e));
  if (!token) return { duplicate: true };
  const info = store.read((s) => {
    const p = s.digitalPurchases!.find((x) => x.id === e.purchaseId)!;
    const book = s.digitalProducts!.find((x) => x.id === p.productId)!;
    return { p, title: (p.locale === "fr" && book.fr?.title) || book.title, footer: footerFrom(s.settings) };
  });
  const url = absolute(`/api/book/download/${token}`);
  const mail = bookDownloadEmail(info.p.locale, { name: info.p.name, title: info.title, url, days: DOWNLOAD_DAYS, max: MAX_DOWNLOADS, amountCents: info.p.amountCents }, info.footer);
  await (await getEmailProvider()).send({ to: info.p.email, subject: mail.subject, body: mail.body, html: mail.html }).catch((err) => console.error("book email failed", info.p.id, err instanceof Error ? err.message : "unknown"));
  await notifyOwnerDevices({ title: "Livre vendu · Book sold", body: `${info.title} · ${formatMoney(info.p.amountCents, "fr")}`, url: "/fr/admin/book", tag: info.p.id }).catch(() => undefined);
  return { duplicate: false };
}
