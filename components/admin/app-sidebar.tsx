"use client";

// Layout from shadcn/ui v4 blocks (sidebar-07 / dashboard-01, MIT): collapsible icon
// sidebar + inset content. Restyled with the brand tokens in app/globals.css.
import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookHeart, BookOpen, Cake, ClipboardList, Contact, LayoutDashboard, Megaphone, MessageSquareText, MessagesSquare, Settings, ShieldCheck, Tag } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from "@/components/ui/sidebar";
import { withLocale, type Locale } from "@/lib/i18n/config";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";

type NavT = AdminDictionary["nav"];
const groups = (t: NavT, L: (p: string) => string) => [
  { label: t.shop, items: [
    { href: L("/admin"), label: t.overview, icon: LayoutDashboard },
    { href: L("/admin/orders"), label: t.orders, icon: ClipboardList },
    { href: L("/admin/catalogue"), label: t.catalogue, icon: Cake },
    { href: L("/admin/recipes"), label: t.recipes, icon: BookOpen },
    { href: L("/admin/book"), label: t.book, icon: BookHeart },
    { href: L("/admin/promotions"), label: t.promotions, icon: Tag },
    { href: L("/admin/analytics"), label: t.analytics, icon: BarChart3 },
  ] },
  { label: t.customers, items: [
    { href: L("/admin/conversations"), label: t.conversations, icon: MessagesSquare },
    { href: L("/admin/contacts"), label: t.contacts, icon: Contact },
    { href: L("/admin/campaigns"), label: t.campaigns, icon: Megaphone },
    { href: L("/admin/whatsapp-templates"), label: t.templates, icon: MessageSquareText },
  ] },
  { label: t.business, items: [
    { href: L("/admin/settings"), label: t.settings, icon: Settings },
    { href: L("/admin/admins"), label: t.admins, icon: ShieldCheck },
  ] },
];

function NavGroups({ pathname, locale, t }: { pathname: string | null; locale: Locale; t: NavT }) {
  const L = (p: string) => withLocale(locale, p);
  const home = L("/admin");
  const active = (href: string) => pathname !== null && (href === home ? pathname === home : pathname.startsWith(href));
  return (
    <>
      {groups(t, L).map((g) => (
        <SidebarGroup key={g.label}>
          <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {g.items.map((i) => (
                <SidebarMenuItem key={i.href}>
                  <SidebarMenuButton asChild isActive={active(i.href)} tooltip={i.label}>
                    <Link href={i.href}><i.icon /><span>{i.label}</span></Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

function ActiveNav({ locale, t }: { locale: Locale; t: NavT }) {
  return <NavGroups pathname={usePathname()} locale={locale} t={t} />;
}

export function AppSidebar({ mode, footer, locale, t }: { mode: string; footer: React.ReactNode; locale: Locale; t: NavT }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link href={withLocale(locale, "/admin")} className="flex items-center gap-2 px-1 py-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
          <span className="truncate font-display text-lg uppercase tracking-[0.14em] group-data-[collapsible=icon]:hidden">Rosy Cake</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {/* The active-link highlight needs the URL, so it streams in; links work immediately. */}
        <Suspense fallback={<NavGroups pathname={null} locale={locale} t={t} />}>
          <ActiveNav locale={locale} t={t} />
        </Suspense>
      </SidebarContent>
      <SidebarFooter>
        <p className="px-2 text-[11px] uppercase tracking-[0.16em] text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">{mode}</p>
        {footer}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
