"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buyBook, type BookFormState } from "@/app/[lang]/(public)/book-actions";

type T = { email: string; name: string; language: string; french: string; english: string; buy: string; buying: string; legal: string };

export function BuyBookForm({ languages, defaultLang, t }: { languages: ("en" | "fr")[]; defaultLang: "en" | "fr"; t: T }) {
  const [state, action, pending] = useActionState<BookFormState, FormData>(buyBook, null);
  const v = state?.values;
  const initial = v?.bookLang ?? (languages.includes(defaultLang) ? defaultLang : languages[0]);
  return (
    <form action={action} className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t.language}</legend>
        <div className="flex gap-2">
          {languages.map((l) => (
            <label key={l} className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-card px-4 has-[:checked]:border-rose has-[:checked]:bg-candy-pink">
              <input type="radio" name="bookLang" value={l} defaultChecked={initial === l} className="accent-rose" />
              {l === "fr" ? t.french : t.english}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-1.5"><Label htmlFor="bk-email">{t.email}</Label><Input id="bk-email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={v?.email} aria-invalid={state?.field === "email" || undefined} /></div>
      <div className="grid gap-1.5"><Label htmlFor="bk-name">{t.name}</Label><Input id="bk-name" name="name" autoComplete="name" defaultValue={v?.name} /></div>
      {state?.error && <p className="text-sm text-destructive" role="alert">{state.error}</p>}
      <Button type="submit" size="lg" className="h-12 rounded-full text-base" disabled={pending}>{pending ? t.buying : t.buy}</Button>
      <p className="text-xs text-muted-foreground">{t.legal}</p>
    </form>
  );
}
