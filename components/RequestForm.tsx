"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const MAX = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

export function RequestForm({ kind, minDate }: { kind: "custom" | "catering"; minDate: string }) {
  const router = useRouter();
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= MAX) { setError(`Up to ${MAX} photos.`); break; }
      if (!TYPES.includes(file.type)) { setError("Photos must be JPEG, PNG, WebP or HEIC."); continue; }
      if (file.size > MAX_BYTES) { setError("Each photo must be 8 MB or less."); continue; }
      next.push({ file, url: URL.createObjectURL(file) });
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
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
      router.push(json.trackingUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <input type="hidden" name="kind" value={kind} />
      <div className="field">
        <label htmlFor="description">{kind === "catering" ? "Your event and what you'd like" : "Describe your cake"}</label>
        <textarea id="description" name="description" required minLength={10} maxLength={3000} className="input" placeholder={kind === "catering" ? "Office party for 40, mostly finger desserts, sage and ivory colours…" : "Two tiers, ivory buttercream, fresh roses, for a 40th birthday…"} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="requestedDate">Event date</label>
          <input id="requestedDate" name="requestedDate" type="date" min={minDate} required className="input" />
        </div>
        <div className="field">
          <label htmlFor="guestCount">Guests <span className="font-normal text-muted">(approx.)</span></label>
          <input id="guestCount" name="guestCount" type="number" min={1} max={2000} className="input" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="dietaryNotes">Dietary or allergy notes <span className="font-normal text-muted">(optional)</span></label>
        <input id="dietaryNotes" name="dietaryNotes" maxLength={500} className="input" />
      </div>
      <fieldset className="field">
        <legend>Inspiration photos <span className="font-normal text-muted">(optional, up to {MAX})</span></legend>
        <div className="flex flex-wrap gap-3">
          {files.map((f, i) => (
            <div key={f.url} className="relative h-24 w-24 overflow-hidden rounded-xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt={`Inspiration photo ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" onClick={() => setFiles(files.filter((x) => x !== f))} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-ink/80 text-bone text-sm" aria-label={`Remove photo ${i + 1}`}>×</button>
            </div>
          ))}
          {files.length < MAX && (
            <label className="grid h-24 w-24 cursor-pointer place-items-center rounded-xl border border-dashed border-muted text-center text-xs text-muted hover:border-rose hover:text-rose">
              <span>+ Add<br />photos</span>
              <input ref={inputRef} type="file" name="photos" accept={TYPES.join(",")} multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
            </label>
          )}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Pickup or delivery</legend>
        <div className="flex gap-2">
          {(["pickup", "delivery"] as const).map((f) => (
            <label key={f} className="flex-1 cursor-pointer rounded-xl border border-line bg-white px-3 py-2.5 text-center capitalize has-[:checked]:border-rose has-[:checked]:ring-1 has-[:checked]:ring-rose">
              <input type="radio" name="fulfillment" value={f} checked={fulfillment === f} onChange={() => setFulfillment(f)} className="sr-only" />{f}
            </label>
          ))}
        </div>
      </fieldset>
      {fulfillment === "delivery" && (
        <div className="field"><label htmlFor="deliveryAddress">Venue / address</label><input id="deliveryAddress" name="deliveryAddress" className="input" /></div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field sm:col-span-2"><label htmlFor="name">Your name</label><input id="name" name="name" required autoComplete="name" className="input" /></div>
        <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" className="input" /></div>
        <div className="field"><label htmlFor="phone">Phone / WhatsApp</label><input id="phone" name="phone" type="tel" autoComplete="tel" className="input" /></div>
      </div>
      <p className="hint text-xs text-muted -mt-2">Give us at least one way to reach you.</p>
      <label className="flex gap-3 text-sm"><input type="checkbox" name="marketingEmail" className="mt-1 h-4 w-4 accent-[var(--rose)]" />Send me occasional offers by email (optional).</label>
      {error && <p role="alert" className="rounded-xl bg-shell px-4 py-3 text-sm text-rose-deep">{error}</p>}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">{pending ? "Sending…" : "Send request"}</button>
    </form>
  );
}
