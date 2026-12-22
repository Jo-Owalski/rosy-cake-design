"use client";

import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { useEffect, useState } from "react";
import { withLocale, type Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

type Status = "checking" | "ready" | "invalid" | "saved";

/**
 * Reads the session the email link brings, whichever form it takes: the site's own
 * /auth/confirm route (cookie already set), a PKCE `?code=`, or Supabase's default
 * template, which puts the tokens in the URL fragment. Exported for tests.
 */
export function readLinkParams(href: string) {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  return {
    accessToken: hash.get("access_token"),
    refreshToken: hash.get("refresh_token"),
    code: url.searchParams.get("code"),
    linkError: hash.get("error_description") ?? hash.get("error") ?? url.searchParams.get("error_description"),
  };
}

/** Maps Supabase's error codes to dictionary messages; unknown errors keep their text. */
export function passwordErrorMessage(err: unknown, t: Dictionary["auth"]): string {
  const code = typeof err === "object" && err && "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  const name = typeof err === "object" && err && "name" in err ? String((err as { name?: unknown }).name ?? "") : "";
  if (code === "same_password") return t.samePassword;
  if (code === "weak_password") return t.weakPassword;
  if (code === "session_not_found" || name === "AuthSessionMissingError") return t.linkExpired;
  return err instanceof Error && err.message ? err.message : t.genericError;
}

export function UpdatePasswordForm({
  className,
  locale,
  t,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { locale: Locale; t: Dictionary["auth"] }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<Status>("checking");
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { accessToken, refreshToken, code, linkError } = readLinkParams(window.location.href);
      if (accessToken && refreshToken) {
        await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      } else if (code) {
        await supabase.auth.exchangeCodeForSession(code);
      }
      // Never leave tokens in the address bar or the history.
      if (window.location.hash || code) window.history.replaceState(null, "", window.location.pathname);
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      if (data.user && !linkError) {
        setEmail(data.user.email ?? null);
        setStatus("ready");
      } else {
        setStatus("invalid");
      }
    })().catch(() => !cancelled && setStatus("invalid"));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setStatus("saved");
      // Full page load: the client router may still hold the earlier redirect of /admin to the
      // login page (visited before signing in) and would show the login page again.
      window.location.assign(withLocale(locale, "/admin"));
    } catch (err: unknown) {
      setError(passwordErrorMessage(err, t));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{t.resetTitle}</CardTitle>
          <CardDescription>
            {status === "ready" && email ? t.newPasswordFor.replace("{email}", email) : t.newPasswordBody}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {status === "checking" && <p className="text-sm text-muted-foreground" role="status">{t.checkingLink}</p>}
          {status === "invalid" && (
            <div className="flex flex-col gap-4" role="alert">
              <p className="text-sm text-destructive">{t.linkExpired}</p>
              <Button asChild className="w-full">
                <Link href={withLocale(locale, "/auth/forgot-password")}>{t.requestNewLink}</Link>
              </Button>
            </div>
          )}
          {status === "saved" && <p className="text-sm font-medium" role="status">{t.passwordSaved}</p>}
          {status === "ready" && (
            <form onSubmit={handleSave}>
              <div className="flex flex-col gap-6">
                <div className="grid gap-2">
                  <Label htmlFor="password">{t.newPassword}</Label>
                  <PasswordInput
                    id="password"
                    autoComplete="new-password"
                    placeholder={t.newPassword}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    showLabel={t.showPassword}
                    hideLabel={t.hidePassword}
                  />
                </div>
                {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? t.saving : t.savePassword}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
