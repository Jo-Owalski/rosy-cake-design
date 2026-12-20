"use client";

// Layout from shadcn/ui v4 blocks (sidebar-07 / dashboard-01, MIT): collapsible icon
// sidebar + inset content. Restyled with the brand tokens in app/globals.css.
import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Cake, ClipboardList, Contact, LayoutDashboard, Megaphone, MessagesSquare, Settings, Tag } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from "@/components/ui/sidebar";

const GROUPS = [
  { label: "Shop", items: [
    { href: "/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/orders", label: "Orders & quotes", icon: ClipboardList },
    { href: "/admin/catalogue", label: "Catalogue", icon: Cake },
    { href: "/admin/promotions", label: "Promotions", icon: Tag },
    { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  ] },
  { label: "Customers", items: [
    { href: "/admin/conversations", label: "Conversations", icon: MessagesSquare },
    { href: "/admin/contacts", label: "Contacts", icon: Contact },
    { href: "/admin/campaigns", label: "Campaigns", icon: Megaphone },
  ] },
  { label: "Business", items: [{ href: "/admin/settings", label: "Settings", icon: Settings }] },
];

function NavGroups({ pathname }: { pathname: string | null }) {
  const active = (href: string) => pathname !== null && (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <>
      {GROUPS.map((g) => (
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

function ActiveNav() {
  return <NavGroups pathname={usePathname()} />;
}

export function AppSidebar({ mode, footer }: { mode: string; footer: React.ReactNode }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link href="/admin" className="flex items-center gap-2 px-1 py-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
          <span className="truncate font-display text-lg uppercase tracking-[0.14em] group-data-[collapsible=icon]:hidden">Rosy Cake</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {/* The active-link highlight needs the URL, so it streams in; links work immediately. */}
        <Suspense fallback={<NavGroups pathname={null} />}>
          <ActiveNav />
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
