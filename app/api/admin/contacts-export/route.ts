import { getAdmin } from "@/lib/auth/admin";
import { getStore } from "@/lib/db";
import { contactsToCsv } from "@/lib/services/contacts";

export async function GET() {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  const csv = getStore().read((s) => contactsToCsv(s));
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="contacts.csv"', "Cache-Control": "no-store" } });
}
