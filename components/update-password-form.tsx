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
import { useRouter } from "next/navigation";
import { useState } from "react";
import { withLocale, type Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

export function UpdatePasswordForm({
  className,
  locale,
  t,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { locale: Locale; t: Dictionary["auth"] }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleForgotPassword = async (
    e: React.SubmitEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      // Update this route to redirect to an authenticated route. The user already has an active session.
      router.push(withLocale(locale, "/admin"));
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : t.genericError);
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
            {t.newPasswordBody}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleForgotPassword}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="password">{t.newPassword}</Label>
                <PasswordInput
                  id="password"
                  autoComplete="new-password"
                  placeholder={t.newPassword}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  showLabel={t.showPassword}
                  hideLabel={t.hidePassword}
                />
              </div>
              {error && <p className="text-sm text-red-500">{error}</p>}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t.saving : t.savePassword}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
