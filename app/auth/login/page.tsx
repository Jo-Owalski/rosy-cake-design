import Link from "next/link";
import { LoginForm } from "@/components/login-form";
import { DemoLoginForm } from "@/components/demo-login-form";
import { supabaseAuthEnabled } from "@/lib/auth/admin";

export const metadata = { title: "Owner login", robots: { index: false } };

export default function Page() {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center gap-6 bg-bone p-6 md:p-10">
      <Link href="/" aria-label="Back to the shop">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.svg" alt="Rosy Cake Design" width={96} height={96} className="size-24" />
      </Link>
      <div className="w-full max-w-sm">{supabaseAuthEnabled() ? <LoginForm /> : <DemoLoginForm />}</div>
    </div>
  );
}
