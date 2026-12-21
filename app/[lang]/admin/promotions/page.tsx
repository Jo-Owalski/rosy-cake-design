import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { FormDialog } from "@/components/admin/form-dialog";
import { DiscountFields, FormActions, MoneyInput, SubmitButton, SwitchField } from "@/components/admin/fields";
import { localDate } from "@/lib/domain/dates";
import { readAdminScope } from "@/lib/admin/run";
import { createPromotionAction, promotionToggleAction } from "../_actions/customers";
import { fmt, formatDay, formatMoney, formatPercentBps } from "@/lib/i18n/format";
import { DataTableToolbar } from "@/components/admin/data-table/toolbar";
import { Pagination, SortHeader, TableEmpty } from "@/components/admin/data-table/parts";
import { RowActions, type RowAction } from "@/components/admin/data-table/row-actions";
import { listPromotions } from "@/lib/services/admin-lists";
import type { Promotion } from "@/lib/domain/promotions";
import { withLocale } from "@/lib/i18n/config";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).promotions.title };
}

export default async function Promotions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const list = await readAdminScope({ allPromotions: true }, (s) => listPromotions(s, sp));
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.promotions;
  const tb = a.table;
  const formatCAD = (c: number) => formatMoney(c, locale);
  const base = withLocale(locale, "/admin/promotions");
  const keys = ["q", "state", "kind", "sort"] as const;
  const params = Object.fromEntries(keys.map((k) => [k, sp[k]]));
  const sortProps = { current: list.sort, base, params, sortLabel: tb.sortBy };
  const filtered = keys.some((k) => k !== "sort" && sp[k]);
  const discount = (p: Promotion) => (p.kind === "percent" ? `${formatPercentBps(p.value, locale)}${locale === "fr" ? "\u00a0%" : "%"}` : formatCAD(p.value));
  const day = (iso: string | null) => (iso ? formatDay(iso.slice(0, 10), locale) : "–");
  // One "⋯" menu per row (same pattern as the other tables): pause/activate, copy the code.
  const actions = (p: Promotion): RowAction[] => [
    { kind: "dialog", label: p.active ? t.pause : t.activate, title: `${p.active ? t.pause : t.activate} · ${p.name}`, content: (
      <form action={promotionToggleAction.bind(null, p.id)} className="grid gap-4">
        <FormActions><SubmitButton>{p.active ? t.pause : t.activate}</SubmitButton></FormActions>
      </form>
    ) },
    ...(p.code ? [{ kind: "copy" as const, label: t.copyCode, value: p.code, done: t.codeCopied }] : []),
  ];
  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        <FormDialog trigger={t.new} title={t.new} triggerVariant="default" triggerSize="default">
          <form action={createPromotionAction} className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2 sm:col-span-2"><Label htmlFor="pn">{a.common.name}</Label><Input id="pn" name="name" required /></div>
            <div className="grid gap-2"><Label htmlFor="pc">{t.code}</Label><Input id="pc" name="code" placeholder="SPRING10" /></div>
            <DiscountFields labels={{ type: a.common.type, percent: t.percent, fixed: t.fixed, value: t.value }} />
            <div className="grid gap-2"><Label htmlFor="pm">{t.minSpend}</Label><MoneyInput id="pm" name="minSpend" defaultValue="0.00" /></div>
            <div className="grid gap-2"><Label htmlFor="ps">{t.starts}</Label><Input id="ps" name="startsAt" type="date" min={localDate()} /></div>
            <div className="grid gap-2"><Label htmlFor="pe">{t.ends}</Label><Input id="pe" name="endsAt" type="date" min={localDate()} /></div>
            <div className="grid gap-2"><Label htmlFor="pu">{t.limit}</Label><Input id="pu" name="usageLimit" type="number" min={1} /></div>
            <SwitchField name="showOnStorefront" label={t.storefront} className="sm:col-span-2" />
            <FormActions><SubmitButton>{t.create}</SubmitButton></FormActions>
          </form>
        </FormDialog>
      </PageHeader>
      <DataTableToolbar
        searchLabel={a.common.search}
        searchPlaceholder={t.searchPlaceholder}
        resetLabel={tb.reset}
        filters={[
          { key: "state", label: tb.state, options: [{ value: "", label: tb.any }, { value: "active", label: tb.active }, { value: "paused", label: tb.paused }] },
          { key: "kind", label: tb.type, options: [{ value: "", label: tb.allTypes }, { value: "percent", label: t.percent }, { value: "fixed", label: t.fixed }] },
        ]}
      />
      {list.total === 0 ? (
        <TableEmpty>{filtered ? tb.noResults : t.empty}</TableEmpty>
      ) : (
        <>
          <div className="hidden overflow-auto rounded-lg border border-line bg-card md:block">
            <Table>
              <TableHeader className="bg-muted/60">
                <TableRow>
                  <TableHead><SortHeader label={a.common.name} sortKey="name" {...sortProps} /></TableHead>
                  <TableHead>{t.code}</TableHead>
                  <TableHead>{t.discount}</TableHead>
                  <TableHead>{t.minimum}</TableHead>
                  <TableHead><SortHeader label={t.used} sortKey="used" {...sortProps} /></TableHead>
                  <TableHead><SortHeader label={t.dates} sortKey="ends" {...sortProps} /></TableHead>
                  <TableHead>{a.common.status}</TableHead>
                  <TableHead className="text-right"><span className="sr-only">{tb.actions}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="font-mono text-xs">{p.code ?? t.automatic}</TableCell>
                    <TableCell className="tabular-nums">{discount(p)}</TableCell>
                    <TableCell className="tabular-nums">{formatCAD(p.minSpendCents)}</TableCell>
                    <TableCell className="tabular-nums">{p.usageCount}{p.usageLimit ? ` / ${p.usageLimit}` : ""}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{day(p.startsAt)} → {day(p.endsAt)}</TableCell>
                    <TableCell><StatusBadge status={p.active ? "active" : "paused"} /></TableCell>
                    <TableCell><div className="flex items-center justify-end"><RowActions label={fmt(tb.actionsFor, { name: p.name })} actions={actions(p)} /></div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="grid gap-2 md:hidden">
            {list.rows.map((p) => (
              <li key={p.id} className="rounded-lg border border-line bg-card p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground"><span className="font-mono">{p.code ?? t.automatic}</span> · {discount(p)} · {p.usageCount}{p.usageLimit ? ` / ${p.usageLimit}` : ""}</p>
                  </div>
                  <RowActions label={fmt(tb.actionsFor, { name: p.name })} actions={actions(p)} />
                </div>
                <div className="mt-2"><StatusBadge status={p.active ? "active" : "paused"} /></div>
              </li>
            ))}
          </ul>
          <Pagination page={list.page} pages={list.pages} total={list.total} base={base} params={params} labels={{ total: tb.promotionsTotal, page: tb.page, previous: tb.previous, next: tb.next }} />
        </>
      )}
    </>
  );
}
