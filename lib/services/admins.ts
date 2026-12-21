import { DomainError } from "./common";

/** One dashboard admin: a Supabase Auth user with an admin_profiles row. */
export type AdminAccount = {
  userId: string;
  email: string;
  role: "owner" | "staff";
  active: boolean;
  /** The super-owner (feussilassi@gmail.com): never removed, deactivated or demoted. */
  protected: boolean;
  confirmed: boolean;
  lastSignInAt: string | null;
  invitedAt: string | null;
};

export type AdminChange = "deactivate" | "reactivate" | "remove";

/**
 * The same rules the database enforces (supabase/migrations/20261221150000_admin_management.sql),
 * checked first so the owner gets a clear message instead of a database error.
 */
export function assertAdminChange(all: AdminAccount[], targetId: string, change: AdminChange, actorId: string) {
  const target = all.find((a) => a.userId === targetId);
  if (!target) throw new DomainError("Admin not found", "not_found");
  if (change === "reactivate") return target;
  if (target.protected) throw new DomainError("This admin is the protected owner and cannot be removed or deactivated.");
  const othersActive = all.filter((a) => a.active && a.userId !== targetId).length;
  if (target.active && othersActive === 0) throw new DomainError("At least one active admin must remain.");
  if (targetId === actorId && othersActive === 0) throw new DomainError("At least one active admin must remain.");
  return target;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAdminEmail(raw: string) {
  const email = raw.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) throw new DomainError("Enter a valid email");
  return email;
}

export function assertCanInvite(all: AdminAccount[], email: string) {
  if (all.some((a) => a.email.toLowerCase() === email)) throw new DomainError("This person is already an admin.");
}
