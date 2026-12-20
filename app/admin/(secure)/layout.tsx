import Link from "next/link";
import { requireAdmin, endAdminSession } from "@/lib/auth/admin";
import { redirect } from "next/navigation";
import { readState } from "@/lib/data";

export const metadata = { title: { default: "Dashboard", template: "%s · Owner" }, robots: { index: false } };

const NAV = [
  ["/admin", "Overview"],
  ["/admin/orders", "Orders"],
  ["/admin/catalogue", "Catalogue"],
  ["/admin/contacts", "Contacts"],
  ["/admin/promotions", "Promotions"],
  ["/admin/communications", "Communications"],
  ["/admin/settings", "Settings"],
] as const;

async function logout() {
  "use server";
  await endAdminSession();
  redirect("/admin/login");
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const demo = await readState((s) => s.settings.isDemoData);
  return (
    <div className="min-h-dvh bg-[#faf7f5] text-ink md:grid md:grid-cols-[220px_1fr]">
      <aside className="border-b border-line bg-ivory md:min-h-dvh md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:block md:px-5 md:py-6">
          <Link href="/admin" className="font-display text-xl tracking-[0.14em] uppercase">Rosy · Owner</Link>
          <form action={logout} className="md:mt-2"><button className="text-xs text-muted underline">Sign out</button></form>
        </div>
        <nav aria-label="Admin" className="overflow-x-auto">
          <ul className="flex gap-1 px-3 pb-2 text-sm md:flex-col md:px-3">
            {NAV.map(([href, label]) => (
              <li key={href}><Link href={href} className="block whitespace-nowrap rounded-lg px-3 py-2.5 hover:bg-shell">{label}</Link></li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="min-w-0">
        {demo && <div className="bg-ink px-4 py-1.5 text-center text-xs text-bone">DEMO — fictional data. Outbound messages and charges are disabled.</div>}
        <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
