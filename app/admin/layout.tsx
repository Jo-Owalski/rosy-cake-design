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

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · Owner dashboard" }, robots: { index: false, follow: false } };

async function ModeLabel() {
  await connection();
  const modes = providerModes();
  const live = env().APP_MODE === "live";
  return <span className="text-xs text-muted-foreground">{live ? "Live mode" : "Mock mode"} · Stripe {modes.stripe} · email {modes.resend} · WhatsApp {modes.meta} · AI {modes.ai}</span>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar mode="Owner dashboard" footer={<LogoutButton className="w-full justify-start" />} />
      <SidebarInset className="bg-bone">
        <header className="flex h-14 items-center gap-2 border-b border-line bg-ivory px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <Suspense fallback={null}><ModeLabel /></Suspense>
        </header>
        <div className="mx-auto w-full max-w-6xl min-w-0 p-4 md:p-8">
          <Suspense fallback={<div className="h-64" aria-busy="true" />}>{children}</Suspense>
        </div>
        <Suspense fallback={null}><FlashToast /></Suspense>
      </SidebarInset>
    </SidebarProvider>
  );
}
