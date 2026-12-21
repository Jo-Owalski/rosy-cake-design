import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MockNote, PageHeader, StatusBadge } from "@/components/admin/ui";
import { FormDialog } from "@/components/admin/form-dialog";
import { RowActions, type RowAction } from "@/components/admin/data-table/row-actions";
import { FormActions, SubmitButton } from "@/components/admin/fields";
import { TableEmpty } from "@/components/admin/data-table/parts";
import { getAdmin, requireAdmin } from "@/lib/auth/admin";
import { listAdmins } from "@/lib/admin/admins";
import { liveSendsAllowed } from "@/lib/config/env";
import { changeAdminAction, inviteAdminAction, resendAdminInviteAction } from "../_actions/admins";
import { fmt } from "@/lib/i18n/format";
import { localeTag } from "@/lib/i18n/config";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";
import type { AdminAccount } from "@/lib/services/admins";

export async function generateMetadata() {
  return { title: (await getAdminDictionary()).admins.title };
}

export default async function AdminsPage() {
  await requireAdmin();
  const me = await getAdmin();
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  const t = a.admins;
  const state = await listAdmins();
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(localeTag[locale], { timeZone: "America/Edmonton", dateStyle: "medium", timeStyle: "short" }) : t.never);

  if (!state.available) {
    return (
      <>
        <PageHeader title={t.title} description={t.description} />
        <MockNote>{t.unavailable}</MockNote>
      </>
    );
  }
  const editable = state.migrated;
  /** Same pattern as the other tables: one "⋯" button per row, each action in a dialog. */
  const actions = (x: AdminAccount): RowAction[] => {
    if (!editable || x.protected) return [];
    const change = changeAdminAction.bind(null, x.userId);
    const confirm = (kind: "deactivate" | "reactivate" | "remove", text: string, label: string, destructive = false) => (
      <form action={change} className="grid gap-4">
        <input type="hidden" name="change" value={kind} />
        <p className="text-sm text-muted-foreground">{text}</p>
        <FormActions><SubmitButton variant={destructive ? "destructive" : "default"}>{label}</SubmitButton></FormActions>
      </form>
    );
    const list: RowAction[] = [];
    if (!x.lastSignInAt)
      list.push({ kind: "dialog", label: t.resend, title: t.resend, content: (
        <form action={resendAdminInviteAction.bind(null, x.userId)} className="grid gap-4">
          <p className="text-sm text-muted-foreground">{x.email}</p>
          <FormActions><SubmitButton>{t.resend}</SubmitButton></FormActions>
        </form>
      ) });
    list.push(
      x.active
        ? { kind: "dialog", label: t.deactivate, title: fmt(t.deactivateTitle, { email: x.email }), content: confirm("deactivate", t.deactivateText, t.deactivate) }
        : { kind: "dialog", label: t.reactivate, title: t.reactivate, content: confirm("reactivate", x.email, t.reactivate) },
      { kind: "separator" },
      { kind: "dialog", label: t.remove, title: fmt(t.removeTitle, { email: x.email }), content: confirm("remove", t.removeText, t.remove, true) },
    );
    return list;
  };
  const menu = (x: AdminAccount) => {
    const list = actions(x);
    return list.length ? <RowActions label={fmt(a.table.actionsFor, { name: x.email })} actions={list} /> : null;
  };
  const role = (x: AdminAccount) =>
    x.protected ? <span className="inline-flex items-center gap-1 font-medium"><ShieldCheck className="size-4 text-rose" aria-hidden />{t.superOwner}</span> : t.admin;
  const name = (x: AdminAccount) => <>{x.email}{me?.id === x.userId && <span className="ml-1 text-xs text-muted-foreground">({t.you})</span>}</>;
  const signIn = (x: AdminAccount) => (x.lastSignInAt ? when(x.lastSignInAt) : t.invited);

  return (
    <>
      <PageHeader title={t.title} description={t.description}>
        {editable && (
          <FormDialog trigger={t.invite} title={t.invite} description={t.inviteHint} triggerVariant="default" triggerSize="default">
            <form action={inviteAdminAction} className="grid gap-4">
              <div className="grid gap-2"><Label htmlFor="ae">{t.email}</Label><Input id="ae" name="email" type="email" required autoComplete="off" /></div>
              <FormActions><SubmitButton>{t.inviteButton}</SubmitButton></FormActions>
            </form>
          </FormDialog>
        )}
      </PageHeader>
      <div className="mb-4 grid gap-2">
        {!editable && <MockNote>{t.needsMigration}</MockNote>}
        {!liveSendsAllowed() && <MockNote>{t.sendsOff}</MockNote>}
      </div>
      {state.admins.length === 0 ? (
        <TableEmpty>{t.empty}</TableEmpty>
      ) : (
        <>
          <div className="hidden overflow-auto rounded-lg border border-line bg-card md:block">
            <Table>
              <TableHeader className="bg-muted/60">
                <TableRow>
                  <TableHead>{t.email}</TableHead>
                  <TableHead>{t.role}</TableHead>
                  <TableHead>{t.access}</TableHead>
                  <TableHead>{t.signIn}</TableHead>
                  <TableHead className="text-right"><span className="sr-only">{a.table.actions}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.admins.map((x) => (
                  <TableRow key={x.userId}>
                    <TableCell className="font-medium">{name(x)}</TableCell>
                    <TableCell>{role(x)}</TableCell>
                    <TableCell><StatusBadge status={x.active ? "active" : "inactive"} /></TableCell>
                    <TableCell className="text-sm whitespace-nowrap">{signIn(x)}</TableCell>
                    <TableCell><div className="flex justify-end">{menu(x)}</div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="grid gap-2 md:hidden">
            {state.admins.map((x) => (
              <li key={x.userId} className="rounded-lg border border-line bg-card p-3 text-sm">
                <p className="truncate font-medium">{name(x)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{signIn(x)}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">{role(x)}<StatusBadge status={x.active ? "active" : "inactive"} /></span>
                  {menu(x)}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">{fmt(t.total, { n: state.admins.length })}</p>
        </>
      )}
    </>
  );
}
