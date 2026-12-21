import { FormActions, SubmitButton } from "@/components/admin/fields";
import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/admin/ui";
import { FormDialog } from "@/components/admin/form-dialog";
import { DataTableToolbar } from "@/components/admin/data-table/toolbar";
import { Pagination, SortHeader, TableEmpty } from "@/components/admin/data-table/parts";
import { RowActions, type RowAction } from "@/components/admin/data-table/row-actions";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";
import { readAdminScope } from "@/lib/admin/run";
import { pageRepos } from "@/lib/db/repos";
import { listContacts, previewContactImport, type ConsentInfo, type ContactRow, type ImportRow } from "@/lib/services/contacts";
import { commitImportAction, contactNumbersAction, previewImportAction, tagsAction } from "../_actions/customers";
import { PhoneFields } from "@/components/forms/phone-fields";
import { fmt, formatInstantDate } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import { translateError } from "@/lib/i18n/errors";
import { withLocale, type Locale } from "@/lib/i18n/config";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).contacts.title };
}

type CT = AdminDictionary["contacts"];
type SP = { csv?: string; tags?: string; q?: string; tag?: string; lang?: string; email?: string; whatsapp?: string; sort?: string; page?: string };

/** Consent is shown, never edited here: a tick (granted, with date and source) or a dash. */
function ConsentMark({ info, t, locale }: { info: ConsentInfo; t: CT; locale: Locale }) {
  const text = info.granted ? fmt(t.consentGranted, { date: formatInstantDate(info.at!, locale), source: info.source ?? "" }) : t.consentNone;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-grid size-7 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={text}>
          {info.granted ? <Check className="size-4 text-rose" aria-hidden /> : <Minus className="size-4 text-muted-foreground/60" aria-hidden />}
        </span>
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

function Tags({ tags, t }: { tags: string[]; t: CT }) {
  if (!tags.length) return <span className="text-muted-foreground">–</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {tags.slice(0, 2).map((x) => <Badge key={x} variant="outline" className="border-line font-normal">{x}</Badge>)}
      {tags.length > 2 && <Badge variant="outline" className="border-line font-normal text-muted-foreground" title={tags.slice(2).join(", ")}>{fmt(t.more, { n: tags.length - 2 })}</Badge>}
    </span>
  );
}

function actionsFor(r: ContactRow, a: AdminDictionary, locale: Locale): RowAction[] {
  const t = a.contacts;
  const c = r.contact;
  const L = (p: string) => withLocale(locale, p);
  const list: RowAction[] = [
    {
      kind: "dialog", label: t.editNumbers, title: fmt(t.numbersFor, { name: c.name }),
      content: (
        <form action={contactNumbersAction.bind(null, c.id)} className="grid gap-3">
          <PhoneFields idPrefix={`${c.id}-`} defaultPhone={c.phoneE164 ?? ""} defaultWhatsapp={c.whatsappE164 ?? ""} labels={{ phone: a.common.phoneContact, phoneHint: a.common.phoneHint, whatsapp: a.common.whatsapp, whatsappHint: a.common.whatsappHint, same: a.common.whatsappSame, prefix: a.common.phonePrefix }} />
          <FormActions><SubmitButton>{a.common.save}</SubmitButton></FormActions>
        </form>
      ),
    },
    {
      kind: "dialog", label: t.editTags, title: fmt(t.tagsFor, { name: c.name }),
      content: (
        <form action={tagsAction.bind(null, c.id)} className="grid gap-3">
          <Label htmlFor={`tags-${c.id}`}>{t.tags}</Label>
          <Input id={`tags-${c.id}`} name="tags" defaultValue={c.tags.join(", ")} placeholder={t.tagsPlaceholder} />
          <FormActions><SubmitButton>{a.common.save}</SubmitButton></FormActions>
        </form>
      ),
    },
    { kind: "separator" },
    { kind: "link", label: t.viewOrders, href: L(`/admin/orders?contact=${c.id}`) },
  ];
  if (r.conversationId) list.push({ kind: "link", label: t.openConversation, href: L(`/admin/conversations/${r.conversationId}`) });
  if (c.whatsappE164) list.push({ kind: "copy", label: t.copyWhatsapp, value: c.whatsappE164, done: t.copied });
  return list;
}

export default async function Contacts({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.contacts;
  // Contacts and consent come from the contacts repository; order counts and conversations from their areas.
  const { orders, conversations } = await readAdminScope({ allOrders: true, allConversations: "without-messages" }, (s) => ({ orders: s.orders, conversations: s.conversations }));
  const repo = (await pageRepos()).contacts;
  const [contacts, consent] = await Promise.all([repo.listContacts(), repo.listConsent()]);
  const source = { contacts, ...consent, orders, conversations };
  const list = listContacts(source, { q: sp.q, tag: sp.tag, lang: sp.lang, email: sp.email, whatsapp: sp.whatsapp, sort: sp.sort, page: Number(sp.page) || 1 });
  const rows = sp.csv ? previewContactImport(source, sp.csv) : null;
  const newRows = rows?.filter((r) => r.status === "new").length ?? 0;
  const base = withLocale(locale, "/admin/contacts");
  const params = { q: sp.q, tag: sp.tag, lang: sp.lang, email: sp.email, whatsapp: sp.whatsapp, sort: sp.sort };
  const sortProps = { current: list.sort, base, params, sortLabel: t.sortBy };
  const consentOptions = [{ value: "", label: t.anyConsent }, { value: "yes", label: t.consentYes }, { value: "no", label: t.consentNo }];
  const filtered = Object.entries(params).some(([k, v]) => k !== "sort" && v);
  const date = (iso: string) => formatInstantDate(iso, locale);
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><a href="/api/admin/contacts-export" download>{t.export}</a></Button>
          <ImportDialog locale={locale} t={t} a={a} csv={sp.csv} tags={sp.tags} rows={rows} newRows={newRows} />
        </div>
      </PageHeader>
      <DataTableToolbar
        searchLabel={t.searchLabel}
        searchPlaceholder={t.searchPlaceholder}
        resetLabel={t.reset}
        filters={[
          { key: "tag", label: t.filterTag, options: [{ value: "", label: t.allTags }, ...list.tags.map((x) => ({ value: x, label: x }))] },
          { key: "lang", label: t.filterLanguage, options: [{ value: "", label: t.allLanguages }, { value: "en", label: a.languages.en }, { value: "fr", label: a.languages.fr }] },
          { key: "email", label: t.filterEmail, options: consentOptions },
          { key: "whatsapp", label: t.filterWhatsapp, options: consentOptions },
        ]}
      />
      {list.total === 0 ? (
        <TableEmpty>{filtered ? t.noResults : t.empty}</TableEmpty>
      ) : (
        <>
          {/* Desktop and tablet: table with sticky header */}
          <div className="hidden max-h-[70vh] overflow-auto rounded-lg border border-line bg-card md:block">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
                <TableRow>
                  <TableHead><SortHeader label={t.colName} sortKey="name" {...sortProps} /></TableHead>
                  <TableHead>{t.colPhone}</TableHead>
                  <TableHead>{t.colWhatsapp}</TableHead>
                  <TableHead>{t.language}</TableHead>
                  <TableHead>{t.tags}</TableHead>
                  <TableHead className="text-center">{t.colEmailConsent}</TableHead>
                  <TableHead className="text-center">{t.colWhatsappConsent}</TableHead>
                  <TableHead className="text-right"><SortHeader label={t.orders} sortKey="orders" {...sortProps} /></TableHead>
                  <TableHead><SortHeader label={t.colCreated} sortKey="created" {...sortProps} /></TableHead>
                  <TableHead className="w-12"><span className="sr-only">{t.colActions}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((r) => (
                  <TableRow key={r.contact.id}>
                    <TableCell>
                      <span className="block font-medium">{r.contact.name}</span>
                      <span className="block text-xs text-muted-foreground">{r.contact.email ?? "–"}</span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.contact.phoneE164 ?? "–"}</TableCell>
                    <TableCell className="font-mono text-xs">{r.contact.whatsappE164 ?? "–"}</TableCell>
                    <TableCell><Badge variant="outline" className="border-line font-medium uppercase">{r.contact.preferredLocale ?? "en"}</Badge></TableCell>
                    <TableCell><Tags tags={r.contact.tags} t={t} /></TableCell>
                    <TableCell className="text-center"><ConsentMark info={r.email} t={t} locale={locale} /></TableCell>
                    <TableCell className="text-center"><ConsentMark info={r.whatsapp} t={t} locale={locale} /></TableCell>
                    <TableCell className="text-right tabular-nums">{r.orders}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{date(r.contact.createdAt)}</TableCell>
                    <TableCell><RowActions label={fmt(t.actionsFor, { name: r.contact.name })} actions={actionsFor(r, a, locale)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {/* Phones: compact cards */}
          <ul className="grid gap-2 md:hidden">
            {list.rows.map((r) => (
              <li key={r.contact.id} className="rounded-lg border border-line bg-card p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.contact.name} <Badge variant="outline" className="ml-1 border-line align-middle uppercase">{r.contact.preferredLocale ?? "en"}</Badge></p>
                    <p className="truncate text-xs text-muted-foreground">{r.contact.email ?? "–"}</p>
                  </div>
                  <RowActions label={fmt(t.actionsFor, { name: r.contact.name })} actions={actionsFor(r, a, locale)} />
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">{t.colPhone}</dt><dd className="font-mono">{r.contact.phoneE164 ?? "–"}</dd>
                  <dt className="text-muted-foreground">{t.colWhatsapp}</dt><dd className="font-mono">{r.contact.whatsappE164 ?? "–"}</dd>
                  <dt className="text-muted-foreground">{t.colEmailConsent}</dt><dd><ConsentMark info={r.email} t={t} locale={locale} /></dd>
                  <dt className="text-muted-foreground">{t.colWhatsappConsent}</dt><dd><ConsentMark info={r.whatsapp} t={t} locale={locale} /></dd>
                  <dt className="text-muted-foreground">{t.orders}</dt><dd>{r.orders}</dd>
                </dl>
                {r.contact.tags.length > 0 && <div className="mt-2"><Tags tags={r.contact.tags} t={t} /></div>}
              </li>
            ))}
          </ul>
          <Pagination page={list.page} pages={list.pages} total={list.total} base={base} params={{ ...params }} labels={{ total: t.total, page: t.page, previous: t.previous, next: t.next }} />
        </>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{t.consentNote}</p>
    </>
  );
}

function ImportDialog({ locale, t, a, csv, tags, rows, newRows }: { locale: Locale; t: AdminDictionary["contacts"]; a: AdminDictionary; csv?: string; tags?: string; rows: ImportRow[] | null; newRows: number }) {
  const data = { rows };
  return (
        <FormDialog kind="sheet" trigger={t.importTitle} title={t.importTitle} description={t.importDescription} defaultOpen={!!csv}>
          <form action={previewImportAction} className="grid gap-3">
            <Textarea name="csv" defaultValue={csv ?? "name,phone,email\n"} className="min-h-28 font-mono text-xs" aria-label={t.csv} />
            <Input name="tags" defaultValue={tags} placeholder={t.tagsPlaceholder} className="max-w-sm" aria-label={t.tags} />
            <FormActions><SubmitButton variant="outline">{t.preview}</SubmitButton></FormActions>
          </form>
          {data.rows && (
            <>
              <Table className="mt-4 text-xs">
                <TableHeader><TableRow><TableHead>{t.line}</TableHead><TableHead>{a.common.name}</TableHead><TableHead>{t.phoneE164}</TableHead><TableHead>{t.result}</TableHead></TableRow></TableHeader>
                <TableBody>{data.rows.map((r) => <TableRow key={r.line}><TableCell>{r.line}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.normalizedPhone ?? r.phone}</TableCell><TableCell>{t.importStatus[r.status]} {r.reason ? translateError(r.reason, locale) : ""}</TableCell></TableRow>)}</TableBody>
              </Table>
              <form action={commitImportAction} className="mt-4">
                <input type="hidden" name="csv" value={csv} />
                <input type="hidden" name="tags" value={tags ?? ""} />
                <SubmitButton disabled={newRows === 0}>{fmt(t.importN, { n: newRows })}</SubmitButton>
              </form>
            </>
          )}
        </FormDialog>
  );
}
