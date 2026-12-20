import Link from "next/link";
import { LoginForm } from "@/components/login-form";
import { DemoLoginForm } from "@/components/demo-login-form";
import { supabaseAuthEnabled } from "@/lib/auth/admin";
import { withLocale } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getDictionary()).auth.ownerLogin, robots: { index: false } };
}

export default async function Page() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center gap-6 bg-bone p-6 md:p-10">
      <Link href={withLocale(locale, "/")} aria-label={t.auth.backToShop}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.svg" alt="Rosy Cake Design" width={96} height={96} className="size-24" />
      </Link>
      <div className="w-full max-w-sm">{supabaseAuthEnabled() ? <LoginForm locale={locale} t={t.auth} /> : <DemoLoginForm t={t.auth} />}</div>
    </div>
  );
}
