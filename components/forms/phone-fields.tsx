"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Field } from "./field";

export type PhoneFieldLabels = { phone: string; phoneHint: string; whatsapp: string; whatsappHint: string; same: string };

/**
 * Contact phone (required) + WhatsApp number. "Same as my phone" is ticked by default; unticking
 * reveals a required WhatsApp field. The server validates both (lib/domain/phone.ts); the
 * browser only helps with the right keyboard and autofill.
 */
export function PhoneFields({ labels, errors = {}, idPrefix = "", className = "", defaultPhone, defaultWhatsapp }: { labels: PhoneFieldLabels; errors?: Record<string, string | undefined>; idPrefix?: string; className?: string; defaultPhone?: string; defaultWhatsapp?: string }) {
  const [same, setSame] = useState(!defaultWhatsapp || defaultWhatsapp === defaultPhone);
  const id = (k: string) => `${idPrefix}${k}`;
  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${className}`}>
      <Field id={id("phone")} label={labels.phone} hint={labels.phoneHint} error={errors.phone}>
        <Input id={id("phone")} name="phone" defaultValue={defaultPhone} type="tel" inputMode="tel" autoComplete="tel" required maxLength={30} aria-invalid={!!errors.phone || undefined} aria-describedby={errors.phone ? `${id("phone")}-err` : undefined} />
      </Field>
      <div className="grid content-start gap-2">
        <label className="flex min-h-11 items-center gap-3 text-sm sm:mt-6">
          <input type="checkbox" name="whatsappSame" checked={same} onChange={(e) => setSame(e.target.checked)} className="size-5 accent-[var(--rose)]" />
          {labels.same}
        </label>
        {!same && (
          <Field id={id("whatsapp")} label={labels.whatsapp} hint={labels.whatsappHint} error={errors.whatsapp}>
            <Input id={id("whatsapp")} name="whatsapp" defaultValue={defaultWhatsapp && defaultWhatsapp !== defaultPhone ? defaultWhatsapp : undefined} type="tel" inputMode="tel" autoComplete="tel" required maxLength={30} aria-invalid={!!errors.whatsapp || undefined} aria-describedby={errors.whatsapp ? `${id("whatsapp")}-err` : undefined} />
          </Field>
        )}
      </div>
    </div>
  );
}
