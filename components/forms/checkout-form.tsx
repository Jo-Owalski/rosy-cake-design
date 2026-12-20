"use client";

import { useActionState, useState } from "react";
import { placeCartOrder, type FormState } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, Choice } from "./field";

export function CheckoutForm({ minDate, deliveryEnabled, deliveryFee }: { minDate: string; deliveryEnabled: boolean; deliveryFee: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(placeCartOrder, undefined);
  const [fulfillment, setFulfillment] = useState("pickup");
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="requestedDate" label="Date needed" error={fe.requestedDate} hint="Closed days and fully booked days are refused.">
          <Input id="requestedDate" name="requestedDate" type="date" min={minDate} required aria-describedby="requestedDate-err" />
        </Field>
        <div className="grid gap-2">
          <span className="text-sm font-medium">Pickup or delivery</span>
          <Choice name="fulfillment" value={fulfillment} onChange={setFulfillment} options={[{ value: "pickup", label: "Pickup" }, ...(deliveryEnabled ? [{ value: "delivery", label: "Delivery" }] : [])]} />
        </div>
      </div>
      {fulfillment === "delivery" && (
        <Field id="deliveryAddress" label="Delivery address" hint={`Delivery fee ${deliveryFee} within our service area.`}>
          <Input id="deliveryAddress" name="deliveryAddress" autoComplete="street-address" />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Your name" error={fe.name} className="sm:col-span-2">
          <Input id="name" name="name" required autoComplete="name" aria-describedby="name-err" />
        </Field>
        <Field id="email" label="Email" error={fe.email}>
          <Input id="email" name="email" type="email" autoComplete="email" aria-describedby="email-err" />
        </Field>
        <Field id="phone" label="Phone / WhatsApp">
          <Input id="phone" name="phone" type="tel" autoComplete="tel" />
        </Field>
      </div>
      <Field id="notes" label={<>Notes <span className="font-normal text-muted-foreground">(dietary needs, colours…)</span></>}>
        <Textarea id="notes" name="notes" maxLength={1000} />
      </Field>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">Have a promo code?</summary>
        <Input name="promoCode" className="mt-2" aria-label="Promo code" />
      </details>
      <fieldset className="grid gap-2 text-sm">
        <legend className="sr-only">Optional updates</legend>
        <label className="flex gap-3"><input type="checkbox" name="marketingEmail" className="mt-1 size-4 accent-[var(--rose)]" />Send me occasional offers by email (optional).</label>
        <label className="flex gap-3"><input type="checkbox" name="marketingWhatsapp" className="mt-1 size-4 accent-[var(--rose)]" />Send me occasional offers on WhatsApp (optional).</label>
      </fieldset>
      {state?.error && <p role="alert" className="bg-shell px-4 py-3 text-sm text-rose-deep">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full rounded-full">{pending ? "Placing order…" : "Place order and pay deposit"}</Button>
      <p className="text-center text-xs text-muted-foreground">Prices, tax and the deposit are recalculated on our side and shown on the next page before you pay.</p>
    </form>
  );
}
