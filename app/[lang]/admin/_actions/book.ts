"use server";

import { runAdmin } from "@/lib/admin/run";
import { requireAdmin } from "@/lib/auth/admin";
import { storeFor } from "@/lib/db/repos";
import { checkUpload } from "@/lib/domain/uploads";
import { objectHead, putObject, signedUploadUrl } from "@/lib/storage";
import { DomainError, newId } from "@/lib/services/common";
import { issueDownload, saveBook, setBookCover, setBookFile, DOWNLOAD_DAYS, MAX_DOWNLOADS } from "@/lib/services/digital";
import { getEmailProvider } from "@/lib/providers";
import { bookDownloadEmail } from "@/lib/email/messages";
import { footerFrom } from "@/lib/email/layout";
import { absolute } from "@/lib/seo";
import { translateAdmin } from "@/lib/i18n/admin-messages";
import { requestLocale } from "@/lib/i18n/server";

const back = "/admin/book";
const isPdf = (b: Uint8Array | null) => !!b && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF

export async function saveBookAction(form: FormData) {
  return runAdmin(back, async (actor) => {
    const get = (k: string) => String(form.get(k) ?? "");
    await (await storeFor({ digital: true })).tx((s) => saveBook(s, { title: get("title"), titleFr: get("titleFr"), description: get("description"), descriptionFr: get("descriptionFr"), price: get("price"), published: form.get("published") === "on" ? "on" : "" }, actor));
  }, "Recipe book saved");
}

export async function uploadBookCoverAction(form: FormData) {
  return runAdmin(back, async (actor) => {
    const file = form.get("image");
    if (!(file instanceof File) || file.size === 0) throw new DomainError("Choose a photo.");
    const data = new Uint8Array(await file.arrayBuffer());
    const check = checkUpload({ size: file.size, type: file.type }, data.subarray(0, 16));
    if (!check.ok) throw new DomainError(check.reason);
    const key = newId("img");
    await putObject("catalogue", key, data, check.type);
    await (await storeFor({ digital: true })).tx((s) => setBookCover(s, `/media/${key}`, actor));
  }, "Photo added");
}

type Target = { ok: true; mode: "direct"; url: string; key: string } | { ok: true; mode: "server" } | { ok: false; error: string };

/** Live: a one-time link to upload the PDF straight to private storage (large files). Mock: through the server. */
export async function bookUploadTarget(): Promise<Target> {
  await requireAdmin();
  const key = newId("book");
  const signed = await signedUploadUrl("private", key).catch(() => null);
  return signed ? { ok: true, mode: "direct", url: signed.url, key } : { ok: true, mode: "server" };
}

/** After a direct upload: the file must really be a PDF before it is attached to the book. */
export async function confirmBookFile(lang: "en" | "fr", key: string): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireAdmin();
  const locale = await requestLocale();
  if (lang !== "en" && lang !== "fr") return { ok: false, error: "Invalid language" };
  if (!isPdf(await objectHead("private", key, 5))) return { ok: false, error: translateAdmin("The file must be a PDF.", locale) };
  await (await storeFor({ digital: true })).tx((s) => setBookFile(s, lang, key, actor));
  return { ok: true };
}

/** Mock / small files: upload through the server (Vercel limits request bodies to about 4.5 MB). */
export async function uploadBookFileAction(lang: "en" | "fr", form: FormData) {
  return runAdmin(back, async (actor) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new DomainError("Choose the PDF file.");
    if (file.size > 4 * 1024 * 1024) throw new DomainError("This file is too large to send this way. Use the live site, which uploads large files directly.");
    const data = new Uint8Array(await file.arrayBuffer());
    if (!isPdf(data)) throw new DomainError("The file must be a PDF.");
    const key = newId("book");
    await putObject("private", key, data, "application/pdf");
    await (await storeFor({ digital: true })).tx((s) => setBookFile(s, lang, key, actor));
  }, "Book file saved");
}

export async function removeBookFileAction(lang: "en" | "fr") {
  return runAdmin(back, async (actor) => {
    await (await storeFor({ digital: true })).tx((s) => setBookFile(s, lang, null, actor));
  }, "Book file removed");
}

/** A new download link for a paid purchase (the old one stops working), emailed to the buyer. */
export async function resendBookLinkAction(purchaseId: string) {
  return runAdmin(back, async (actor) => {
    const store = await storeFor({ digital: true });
    const { token, p, title, footer } = await store.tx((s) => {
      const p = (s.digitalPurchases ?? []).find((x) => x.id === purchaseId);
      if (!p || p.status !== "paid") throw new DomainError("Only a paid purchase can get a new link.");
      p.downloadCount = 0;
      const token = issueDownload(p);
      const book = (s.digitalProducts ?? []).find((x) => x.id === p.productId);
      s.audit.push({ id: newId("aud"), at: new Date().toISOString(), actor, action: "book.link_resent", target: p.id, meta: {} });
      return { token, p: { ...p }, title: (p.locale === "fr" && book?.fr?.title) || book?.title || "", footer: footerFrom(s.settings) };
    });
    const mail = bookDownloadEmail(p.locale, { name: p.name, title, url: absolute(`/api/book/download/${token}`), days: DOWNLOAD_DAYS, max: MAX_DOWNLOADS, amountCents: p.amountCents }, footer);
    await (await getEmailProvider()).send({ to: p.email, subject: mail.subject, body: mail.body, html: mail.html });
  }, "A new download link was emailed.");
}
