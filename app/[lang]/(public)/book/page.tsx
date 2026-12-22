import Image from "next/image";
import { storeFor } from "@/lib/db/repos";
import { pageMetadata } from "@/lib/seo";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { bookLanguages, bookOnSale, theBook } from "@/lib/services/digital";
import { applyBps } from "@/lib/domain/money";
import { fmt, formatMoney } from "@/lib/i18n/format";
import { BuyBookForm } from "@/components/book/buy-form";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return pageMetadata(locale, "/book", t.book.title, t.book.description);
}

/** The digital recipe book: on sale only when published with a PDF; otherwise "coming soon". */
export default async function BookPage() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  const { book, taxBps, taxLabel } = (await storeFor({ digital: true })).read((s) => ({ book: theBook(s), taxBps: s.settings.taxBps, taxLabel: s.settings.taxLabel }));
  const onSale = bookOnSale(book);
  const title = book ? (locale === "fr" && book.fr?.title) || book.title : t.book.title;
  const description = book ? (locale === "fr" && book.fr?.description) || book.description : "";
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 sm:py-14 md:grid-cols-[0.9fr_1.1fr] md:items-start">
      <div className="relative aspect-[3/4] overflow-hidden rounded-[2rem] bg-candy-lavender">
        {book?.coverPath ? <Image src={book.coverPath} alt={title} fill priority sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" /> : <div className="grid size-full place-items-center p-8 text-center font-display text-3xl">{title}</div>}
      </div>
      <div>
        <p className="eyebrow">{t.book.eyebrow}</p>
        <h1 className="mt-2 font-display text-4xl leading-tight sm:text-5xl">{title}</h1>
        {description && <p className="mt-4 whitespace-pre-line text-muted-foreground">{description}</p>}
        {onSale && book ? (
          <>
            <p className="mt-6 text-2xl font-semibold">{formatMoney(book.priceCents, locale)} <span className="text-sm font-normal text-muted-foreground">{fmt(t.book.plusTax, { tax: taxLabel, amount: formatMoney(applyBps(book.priceCents, taxBps), locale) })}</span></p>
            <div className="mt-6"><BuyBookForm languages={bookLanguages(book)} defaultLang={locale} t={t.book} /></div>
          </>
        ) : (
          <p className="mt-6 rounded-2xl bg-candy-lemon p-5">{t.book.soon}</p>
        )}
      </div>
    </div>
  );
}
