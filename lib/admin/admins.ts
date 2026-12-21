import "server-only";
import { env, liveSendsAllowed } from "@/lib/config/env";
import { supabaseAuthEnabled } from "@/lib/auth/admin";
import { storeFor } from "@/lib/db/repos";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit, DomainError } from "@/lib/services/common";
import { assertAdminChange, assertCanInvite, normalizeAdminEmail, type AdminAccount, type AdminChange } from "@/lib/services/admins";

/**
 * Dashboard admins = Supabase Auth users with an admin_profiles row. Server-only, with the
 * secret key. The protection rules are checked here (clear messages) and again by the database
 * triggers in supabase/migrations/20261221150000_admin_management.sql.
 */
export type AdminsState =
  | { available: false; reason: "no_supabase" }
  | { available: true; migrated: boolean; admins: AdminAccount[] };

export async function listAdmins(): Promise<AdminsState> {
  if (!supabaseAuthEnabled() || !process.env.SUPABASE_SECRET_KEY) return { available: false, reason: "no_supabase" };
  const db = createAdminClient();
  const { data: rows, error } = await db.from("admin_profiles").select("*");
  if (error) throw new Error(`Supabase admin_profiles: ${error.message}`);
  const users = new Map<string, { email?: string; email_confirmed_at?: string | null; last_sign_in_at?: string | null; invited_at?: string | null }>();
  for (let page = 1; ; page++) {
    const { data, error: e } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (e) throw new Error(`Supabase auth users: ${e.message}`);
    data.users.forEach((u) => users.set(u.id, u));
    if (data.users.length < 200) break;
  }
  const migrated = (rows ?? []).every((r) => "active" in r && "protected" in r);
  const admins = (rows ?? []).map((r): AdminAccount => {
    const u = users.get(String(r.user_id));
    return {
      userId: String(r.user_id),
      email: String(u?.email ?? r.email ?? ""),
      role: r.role === "staff" ? "staff" : "owner",
      active: r.active !== false,
      protected: r.protected === true,
      confirmed: Boolean(u?.email_confirmed_at),
      lastSignInAt: u?.last_sign_in_at ?? null,
      invitedAt: r.invited_at ?? u?.invited_at ?? null,
    };
  });
  admins.sort((a, b) => Number(b.protected) - Number(a.protected) || a.email.localeCompare(b.email));
  return { available: true, migrated, admins };
}

async function ready() {
  const state = await listAdmins();
  if (!state.available) throw new DomainError("Admin accounts are managed with Supabase, which is not configured here.");
  if (!state.migrated) throw new DomainError("Admin management needs the latest database update. Apply it first.");
  return state.admins;
}

/** Database guard messages → the same sentences the server rules use. */
function dbError(message: string): Error {
  if (/protected_admin/.test(message)) return new DomainError("This admin is the protected owner and cannot be removed or deactivated.");
  if (/last_admin/.test(message)) return new DomainError("At least one active admin must remain.");
  return new Error(`Supabase: ${message}`);
}

const record = async (actor: string, action: string, target: string, meta: Record<string, string | number | boolean | null> = {}) =>
  (await storeFor({})).tx((s) => audit(s, actor, action, target, meta));

/** Creates the account and the admin row. The invite email goes out only when live sends are on. */
export async function inviteAdmin(rawEmail: string, actor: string): Promise<{ emailSent: boolean }> {
  const all = await ready();
  const email = normalizeAdminEmail(rawEmail);
  assertCanInvite(all, email);
  const db = createAdminClient();
  const redirectTo = `${env().APP_URL}/fr/auth/update-password`;
  let userId: string;
  let emailSent = false;
  if (liveSendsAllowed()) {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (error) throw new Error(`Supabase invite: ${error.message}`);
    userId = data.user.id;
    emailSent = true;
  } else {
    // Real sends are off: create the invited account without any email.
    const { data, error } = await db.auth.admin.generateLink({ type: "invite", email });
    if (error) throw new Error(`Supabase invite: ${error.message}`);
    userId = data.user.id;
  }
  const { error } = await db.from("admin_profiles").insert({ user_id: userId, email, role: "owner", active: true, invited_by: actor, invited_at: new Date().toISOString() });
  if (error) throw dbError(error.message);
  await record(actor, "admin.invite", email, { emailSent });
  return { emailSent };
}

export async function changeAdmin(userId: string, change: AdminChange, actorId: string, actor: string) {
  const all = await ready();
  const target = assertAdminChange(all, userId, change, actorId);
  const db = createAdminClient();
  if (change === "remove") {
    // Removing the account also removes its admin row (on delete cascade); the database guard
    // refuses it for the protected owner or the last active admin.
    const { error } = await db.auth.admin.deleteUser(userId);
    if (error) throw dbError(error.message);
  } else {
    const { error } = await db.from("admin_profiles").update({ active: change === "reactivate" }).eq("user_id", userId);
    if (error) throw dbError(error.message);
  }
  await record(actor, `admin.${change}`, target.email);
}

/** A new link to set a password, for someone who has not signed in yet. */
export async function resendAdminInvite(userId: string, actor: string): Promise<{ emailSent: boolean }> {
  const all = await ready();
  const target = all.find((a) => a.userId === userId);
  if (!target) throw new DomainError("Admin not found", "not_found");
  if (target.confirmed && target.lastSignInAt) throw new DomainError("This admin has already signed in.");
  let emailSent = false;
  if (liveSendsAllowed()) {
    const db = createAdminClient();
    const { error } = await db.auth.resetPasswordForEmail(target.email, { redirectTo: `${env().APP_URL}/fr/auth/update-password` });
    if (error) throw new Error(`Supabase: ${error.message}`);
    emailSent = true;
  }
  await record(actor, "admin.resend_invite", target.email, { emailSent });
  return { emailSent };
}
