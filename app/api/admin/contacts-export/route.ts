import { getAdmin } from "@/lib/auth/admin";
import { getRepos } from "@/lib/db/repos";
import { contactsToCsv } from "@/lib/services/contacts";

export async function GET() {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  const csv = contactsToCsv({ contacts: await getRepos().contacts.listContacts() });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="contacts.csv"', "Cache-Control": "no-store" } });
}
