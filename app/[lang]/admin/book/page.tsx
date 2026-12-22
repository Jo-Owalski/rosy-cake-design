import Image from "next/image";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { FormActions, MoneyInput, SubmitButton, SwitchField } from "@/components/admin/fields";
import { MockNote, PageHeader, StatusBadge } from "@/components/admin/ui";
import { BookFileUpload } from "@/components/admin/book-file-upload";
import { readAdminScope } from "@/lib/admin/run";
import { bookOnSale, theBook } from "@/lib/services/digital";
import { fmt, formatDay, formatMoney } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { removeBookFileAction, resendBookLinkAction, saveBookAction, uploadBookCoverAction } from "../_actions/book";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).book.title };
}

/** The digital recipe book: details, one PDF per language, cover, and its sales. */
export default async function AdminBook() {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.book;
  const { book, purchases } = await readAdminScope({ digital: true }, (s) => ({ book: theBook(s), purchases: [...(s.digitalPurchases ?? [])].filter((p) => p.status !== "pending").sort((x, y) => y.createdAt.localeCompare(x.createdAt)) }));
  const money = (c: number) => formatMoney(c, locale);
  const onSale = bookOnSale(book);
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <MockNote>{onSale ? t.onSale : t.notOnSale}</MockNote>
      <form action={saveBookAction} className="mt-4 grid gap-4 rounded-lg border border-line bg-card p-4 md:grid-cols-2">
        <div className="grid gap-1.5"><Label htmlFor="title">{t.titleEn}</Label><Input id="title" name="title" required defaultValue={book?.title} lang="en" /></div>
        <div className="grid gap-1.5"><Label htmlFor="titleFr">{t.titleFr}</Label><Input id="titleFr" name="titleFr" defaultValue={book?.fr?.title} lang="fr" /></div>
        <div className="grid gap-1.5"><Label htmlFor="description">{t.descriptionEn}</Label><Textarea id="description" name="description" rows={5} defaultValue={book?.description} lang="en" /></div>
        <div className="grid gap-1.5"><Label htmlFor="descriptionFr">{t.descriptionFr}</Label><Textarea id="descriptionFr" name="descriptionFr" rows={5} defaultValue={book?.fr?.description} lang="fr" /></div>
        <div className="grid gap-1.5"><Label htmlFor="price">{t.price}</Label><MoneyInput id="price" name="price" defaultValue={book ? (book.priceCents / 100).toFixed(2) : ""} /><p className="text-xs text-muted-foreground">{t.taxNote}</p></div>
        <SwitchField name="published" label={t.published} hint={t.publishedHint} defaultChecked={book?.published} />
        <FormActions className="md:col-span-2"><SubmitButton>{t.save}</SubmitButton></FormActions>
      </form>

      {book && (
        <section className="mt-6 grid gap-4 rounded-lg border border-line bg-card p-4">
          <h2 className="font-medium">{t.files}</h2>
          {(["fr", "en"] as const).map((lang) => {
            const has = lang === "fr" ? book.filePathFr : book.filePathEn;
            return (
              <div key={lang} className="grid gap-2 border-t border-line pt-3 first:border-0 first:pt-0">
                <p className="text-sm"><span className="font-semibold uppercase">{lang}</span> · {has ? t.fileReady : t.noFile}</p>
                <BookFileUpload lang={lang} t={t.upload} />
                {has && <div><ConfirmForm action={removeBookFileAction.bind(null, lang)} trigger={t.removeFile} triggerVariant="ghost" title={t.removeFile} description={t.removeFileDescription} confirmLabel={t.removeFile} cancelLabel={a.common.cancel} destructive /></div>}
              </div>
            );
          })}
          <div className="grid gap-2 border-t border-line pt-3">
            <p className="text-sm font-medium">{t.cover}</p>
            {book.coverPath && <div className="relative aspect-[3/4] w-32 overflow-hidden rounded-lg bg-shell"><Image src={book.coverPath} alt="" fill sizes="128px" className="object-cover" /></div>}
            <form action={uploadBookCoverAction} className="flex flex-wrap items-center gap-2">
              <Input name="image" type="file" accept="image/jpeg,image/png,image/webp" required className="max-w-xs" aria-label={t.cover} />
              <SubmitButton size="sm" variant="outline">{a.catalogue.upload}</SubmitButton>
            </form>
          </div>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 font-medium">{t.sales}</h2>
        {purchases.length === 0 ? <p className="text-sm text-muted-foreground">{t.noSales}</p> : (
          <ul className="grid gap-2">
            {purchases.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-card p-3 text-sm">
                <span><span className="font-medium">{p.email}</span> · {p.locale.toUpperCase()} · {money(p.amountCents)} · {formatDay((p.paidAt ?? p.createdAt).slice(0, 10), locale)}</span>
                <span className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{fmt(t.downloads, { n: p.downloadCount, max: p.maxDownloads })}</span>
                  <StatusBadge status={p.status} />
                  {p.status === "paid" && <ConfirmForm action={resendBookLinkAction.bind(null, p.id)} trigger={t.resend} triggerVariant="outline" title={t.resend} description={fmt(t.resendDescription, { email: p.email })} confirmLabel={t.resend} cancelLabel={a.common.cancel} />}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
