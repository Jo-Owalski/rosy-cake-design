import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MockNote, PageHeader, StatusBadge } from "@/components/admin/ui";
import { FormDialog } from "@/components/admin/form-dialog";
import { ConfirmForm } from "@/components/admin/confirm-form";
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
  const actions = (x: AdminAccount) => {
    if (!editable || x.protected) return null;
    const change = changeAdminAction.bind(null, x.userId);
    return (
      <div className="flex flex-wrap items-center justify-end gap-1">
        {!x.lastSignInAt && <form action={resendAdminInviteAction.bind(null, x.userId)}><SubmitButton size="sm" variant="ghost">{t.resend}</SubmitButton></form>}
        {x.active ? (
          <ConfirmForm action={change} trigger={t.deactivate} title={fmt(t.deactivateTitle, { email: x.email })} description={t.deactivateText} confirmLabel={t.deactivate} cancelLabel={a.common.cancel}>
            <input type="hidden" name="change" value="deactivate" />
          </ConfirmForm>
        ) : (
          <form action={change}><input type="hidden" name="change" value="reactivate" /><SubmitButton size="sm" variant="outline">{t.reactivate}</SubmitButton></form>
        )}
        <ConfirmForm action={change} trigger={t.remove} triggerVariant="ghost" title={fmt(t.removeTitle, { email: x.email })} description={t.removeText} confirmLabel={t.remove} cancelLabel={a.common.cancel} destructive>
          <input type="hidden" name="change" value="remove" />
        </ConfirmForm>
      </div>
    );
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
                    <TableCell>{actions(x)}</TableCell>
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
                  {actions(x)}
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
