import { redirect } from "next/navigation";
import { startAdminSession } from "@/lib/auth/admin";
import { rateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

export const metadata = { title: "Owner login", robots: { index: false } };

async function login(form: FormData) {
  "use server";
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`login:${ip}`, 5, 5 * 60_000)) redirect("/admin/login?error=limit");
  const ok = await startAdminSession(String(form.get("password") ?? ""));
  redirect(ok ? "/admin" : "/admin/login?error=1");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-bone px-5">
      <form action={login} className="w-full max-w-sm rounded-2xl border border-line bg-ivory p-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.svg" alt="Rosy Cake Design" className="mx-auto h-24 w-24" />
        <h1 className="mt-4 text-center font-display text-3xl">Owner dashboard</h1>
        <p className="mt-2 text-center text-xs text-muted">Demo mode: password from ADMIN_DEMO_PASSWORD. Live mode will use invite-only Supabase Auth.</p>
        <div className="field mt-6">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-rose-deep">{error === "limit" ? "Too many attempts. Wait a few minutes." : "Incorrect password."}</p>}
        <button className="btn btn-primary mt-6 w-full">Sign in</button>
      </form>
    </main>
  );
}
