"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, Choice } from "./field";
import { PhoneFields } from "./phone-fields";
import { fmt } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

const MAX = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

/** Custom / catering request with optional multiple reference images (validated again on the server). */
export function RequestForm({ kind, minDate, deliveryEnabled, locale, t, common }: { kind: "custom" | "catering"; minDate: string; deliveryEnabled: boolean; locale: Locale; t: Dictionary["custom"]; common: Dictionary["common"] }) {
  const router = useRouter();
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fulfillment, setFulfillment] = useState("pickup");
  const inputRef = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function addFiles(list: FileList | null) {
    if (!list) return;
    setError(null);
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= MAX) { setError(fmt(t.tooManyPhotos, { max: MAX })); break; }
      if (!TYPES.includes(file.type)) { setError(t.badType); continue; }
      if (file.size > MAX_BYTES) { setError(t.tooBig); continue; }
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      next.push({ file, url });
    }
    setFiles(next);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.delete("photos");
    files.forEach((f) => fd.append("photos", f.file));
    try {
      const res = await fetch("/api/requests", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? common.somethingWrong);
      router.push(json.trackingUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : common.somethingWrong);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={locale} />
      <Field id="description" label={kind === "catering" ? t.describeCatering : t.describeCake}>
        <Textarea id="description" name="description" required minLength={10} maxLength={3000} className="min-h-28" placeholder={kind === "catering" ? t.placeholderCatering : t.placeholderCake} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="requestedDate" label={t.eventDate}><Input id="requestedDate" name="requestedDate" type="date" min={minDate} required /></Field>
        <Field id="guestCount" label={<>{t.guests} <span className="font-normal text-muted-foreground">{common.approx}</span></>}><Input id="guestCount" name="guestCount" type="number" min={1} max={2000} /></Field>
      </div>
      <Field id="dietaryNotes" label={<>{t.dietary} <span className="font-normal text-muted-foreground">{common.optional}</span></>}>
        <Input id="dietaryNotes" name="dietaryNotes" maxLength={500} />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t.photos} <span className="font-normal text-muted-foreground">{fmt(t.photosHint, { max: MAX })}</span></legend>
        <div className="flex flex-wrap gap-3">
          {files.map((f, i) => (
            <div key={f.url} className="relative size-24 overflow-hidden border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt={fmt(t.photoAlt, { n: i + 1 })} className="size-full object-cover" />
              <button type="button" onClick={() => setFiles(files.filter((x) => x !== f))} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-ink/80 text-bone" aria-label={fmt(t.removePhoto, { n: i + 1 })}><X className="size-4" /></button>
            </div>
          ))}
          {files.length < MAX && (
            <label className="grid size-24 cursor-pointer place-items-center border border-dashed border-ink/30 text-center text-xs text-muted-foreground hover:border-rose hover:text-rose has-[:focus-visible]:ring-2">
              <span className="px-1">{t.addPhotos}</span>
              <input ref={inputRef} type="file" name="photos" accept={TYPES.join(",")} multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
            </label>
          )}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <span className="text-sm font-medium">{common.pickup} / {common.delivery}</span>
        <Choice name="fulfillment" value={fulfillment} onChange={setFulfillment} options={[{ value: "pickup", label: common.pickup }, ...(deliveryEnabled ? [{ value: "delivery", label: common.delivery }] : [])]} />
      </div>
      {fulfillment === "delivery" && <Field id="deliveryAddress" label={t.venue}><Input id="deliveryAddress" name="deliveryAddress" /></Field>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label={common.yourName} className="sm:col-span-2"><Input id="name" name="name" required autoComplete="name" /></Field>
        <Field id="email" label={common.email} className="sm:col-span-2"><Input id="email" name="email" type="email" autoComplete="email" /></Field>
      </div>
      <PhoneFields labels={{ phone: common.phoneContact, phoneHint: common.phoneHint, whatsapp: common.whatsappNumber, whatsappHint: common.whatsappHint, same: common.whatsappSame, prefix: common.phonePrefix }} />
      <p className="-mt-2 text-xs text-muted-foreground">{t.reachYou}</p>
      <label className="flex gap-3 text-sm"><input type="checkbox" name="marketingEmail" className="mt-1 size-4 accent-[var(--rose)]" />{t.offersEmail}</label>
      {error && <p role="alert" className="bg-shell px-4 py-3 text-sm text-rose-deep">{error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full rounded-full">{pending ? t.sending : t.send}</Button>
    </form>
  );
}
