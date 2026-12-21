"use server";

import { z } from "zod";
import { runAdmin } from "@/lib/admin/run";
import { getAdmin } from "@/lib/auth/admin";
import { changeAdmin, inviteAdmin, resendAdminInvite } from "@/lib/admin/admins";

const BACK = "/admin/admins";

export async function inviteAdminAction(form: FormData) {
  return runAdmin(BACK, (actor) => inviteAdmin(String(form.get("email") ?? ""), actor), (r) =>
    (r as { emailSent: boolean }).emailSent ? "Admin invited. They will receive an email to choose a password." : "Admin added. No email was sent (real sends are off).",
  );
}

export async function changeAdminAction(userId: string, form: FormData) {
  const change = z.enum(["deactivate", "reactivate", "remove"]).parse(form.get("change"));
  return runAdmin(BACK, async (actor) => changeAdmin(userId, change, (await getAdmin())?.id ?? "", actor), change === "remove" ? "Admin removed" : change === "deactivate" ? "Admin deactivated" : "Admin reactivated");
}

export async function resendAdminInviteAction(userId: string) {
  return runAdmin(BACK, (actor) => resendAdminInvite(userId, actor), (r) =>
    (r as { emailSent: boolean }).emailSent ? "A new link was emailed." : "No email was sent (real sends are off).",
  );
}
