import { Suspense } from "react";
import type { Metadata } from "next";
import { AppSidebar } from "@/components/admin/app-sidebar";
import { FlashToast } from "@/components/admin/flash-toast";
import { LogoutButton } from "@/components/logout-button";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { connection } from "next/server";
import { env } from "@/lib/config/env";
import { providerModes } from "@/lib/providers";
import Link from "next/link";
import { LanguageSwitcher, LanguageSwitcherFallback } from "@/components/layout/language-switcher";
import { withLocale } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import { getAdminDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const a = await getAdminDictionary();
  return {
    title: { default: a.layout.dashboard, template: `%s · ${a.layout.ownerDashboard}` },
    robots: { index: false, follow: false },
    // Separate installable app for the owner (own name, icon and start page).
    manifest: "/manifest-admin.webmanifest",
    appleWebApp: { capable: true, title: "RC Admin", statusBarStyle: "default" },
  };
}

async function ModeLabel() {
  await connection();
  const a = await getAdminDictionary();
  const modes = await providerModes();
  const live = env().APP_MODE === "live";
  return <span className="text-xs text-muted-foreground">{live ? a.layout.live : a.layout.mock} · {fmt(a.layout.modes, modes)}</span>;
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const a = await getAdminDictionary(locale);
  return (
    <SidebarProvider>
      <AppSidebar locale={locale} t={a.nav} mode={a.layout.ownerDashboard} footer={<LogoutButton className="w-full justify-start" label={a.layout.logout} />} />
      <SidebarInset className="min-w-0 bg-bone">
        <header className="flex h-14 items-center gap-2 border-b border-line bg-ivory px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <Suspense fallback={null}><ModeLabel /></Suspense>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <Suspense fallback={<LanguageSwitcherFallback current={locale} label={a.layout.language} otherLabel={a.layout.switchLanguage} />}>
              <LanguageSwitcher current={locale} label={a.layout.language} otherLabel={a.layout.switchLanguage} />
            </Suspense>
            <Link href={withLocale(locale, "/")} className="hidden hover:text-rose sm:inline">{a.layout.viewShop}</Link>
          </div>
        </header>
        <div className="mx-auto w-full max-w-6xl min-w-0 p-4 md:p-8">
          <Suspense fallback={<div className="h-64" aria-busy="true" />}>{children}</Suspense>
        </div>
        <Suspense fallback={null}><FlashToast /></Suspense>
      </SidebarInset>
    </SidebarProvider>
  );
}
