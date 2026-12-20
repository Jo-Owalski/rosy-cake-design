"use client";

import { useActionState } from "react";
import { demoLogin } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DemoLoginForm() {
  const [error, action, pending] = useActionState(demoLogin, undefined);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-2xl">Owner dashboard</CardTitle>
        <CardDescription>Demo mode: Supabase Auth is not configured, so a demo password from .env.local is used. This login is refused in live mode.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="password">Demo password</Label>
            <Input id="password" name="password" type="password" required autoComplete="current-password" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
