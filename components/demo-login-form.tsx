"use client";

import { useActionState } from "react";
import { demoLogin } from "@/app/[lang]/auth/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

export function DemoLoginForm({ t }: { t: Dictionary["auth"] }) {
  const [error, action, pending] = useActionState(demoLogin, undefined);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-2xl">{t.demoTitle}</CardTitle>
        <CardDescription>{t.demoBody}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="password">{t.password}</Label>
            <PasswordInput id="password" name="password" required autoComplete="current-password" showLabel={t.showPassword} hideLabel={t.hidePassword} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={pending}>{pending ? t.signingIn : t.signIn}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
