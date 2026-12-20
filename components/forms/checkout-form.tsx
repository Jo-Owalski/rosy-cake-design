"use client";

import { useActionState, useState } from "react";
import { placeCartOrder, type FormState } from "@/app/[lang]/(public)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, Choice } from "./field";
import { PhoneFields } from "./phone-fields";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/types";

export function CheckoutForm({ minDate, deliveryEnabled, deliveryFee, t, common }: { minDate: string; deliveryEnabled: boolean; deliveryFee: string; t: Dictionary["checkout"]; common: Dictionary["common"] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(placeCartOrder, undefined);
  const [fulfillment, setFulfillment] = useState("pickup");
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="requestedDate" label={t.dateNeeded} error={fe.requestedDate} hint={t.dateHint}>
          <Input id="requestedDate" name="requestedDate" type="date" min={minDate} required aria-describedby="requestedDate-err" />
        </Field>
        <div className="grid gap-2">
          <span className="text-sm font-medium">{t.pickupOrDelivery}</span>
          <Choice name="fulfillment" value={fulfillment} onChange={setFulfillment} options={[{ value: "pickup", label: common.pickup }, ...(deliveryEnabled ? [{ value: "delivery", label: common.delivery }] : [])]} />
        </div>
      </div>
      {fulfillment === "delivery" && (
        <Field id="deliveryAddress" label={t.deliveryAddress} hint={fmt(t.deliveryFee, { fee: deliveryFee })}>
          <Input id="deliveryAddress" name="deliveryAddress" autoComplete="street-address" />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label={common.yourName} error={fe.name} className="sm:col-span-2">
          <Input id="name" name="name" required autoComplete="name" aria-describedby="name-err" />
        </Field>
        <Field id="email" label={common.email} error={fe.email} className="sm:col-span-2">
          <Input id="email" name="email" type="email" autoComplete="email" aria-describedby="email-err" />
        </Field>
      </div>
      <PhoneFields labels={{ phone: common.phoneContact, phoneHint: common.phoneHint, whatsapp: common.whatsappNumber, whatsappHint: common.whatsappHint, same: common.whatsappSame }} errors={fe} />
      <Field id="notes" label={<>{t.notes} <span className="font-normal text-muted-foreground">{t.notesHint}</span></>}>
        <Textarea id="notes" name="notes" maxLength={1000} />
      </Field>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">{t.promo}</summary>
        <Input name="promoCode" className="mt-2" aria-label={t.promoLabel} />
      </details>
      <fieldset className="grid gap-2 text-sm">
        <legend className="sr-only">{t.optionalUpdates}</legend>
        <label className="flex gap-3"><input type="checkbox" name="marketingEmail" className="mt-1 size-4 accent-[var(--rose)]" />{t.offersEmail}</label>
        <label className="flex gap-3"><input type="checkbox" name="marketingWhatsapp" className="mt-1 size-4 accent-[var(--rose)]" />{t.offersWhatsapp}</label>
      </fieldset>
      {state?.error && <p role="alert" className="bg-shell px-4 py-3 text-sm text-rose-deep">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full rounded-full">{pending ? t.placing : t.place}</Button>
      <p className="text-center text-xs text-muted-foreground">{t.recalculated}</p>
    </form>
  );
}
