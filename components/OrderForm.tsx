"use client";

import { useActionState, useState } from "react";
import { placeOrder, type FormState } from "@/app/(public)/actions";

type Variant = { id: string; label: string; servings: string; priceCents: number };
const cad = (c: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(c / 100);

export function OrderForm({ product, minDate, deliveryEnabled, deliveryFee, depositPct }: {
  product: { id: string; variants: Variant[]; flavours: string[]; allowsInscription: boolean };
  minDate: string;
  deliveryEnabled: boolean;
  deliveryFee: string;
  depositPct: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(placeOrder, undefined);
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const fe = state?.fieldErrors ?? {};
  const err = (k: string) => (fe[k] ? <p id={`${k}-err`} className="text-sm text-rose-deep">{fe[k]}</p> : null);

  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="productId" value={product.id} />
      <fieldset className="field">
        <legend>Size</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {product.variants.map((v, i) => (
            <label key={v.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 has-[:checked]:border-rose has-[:checked]:ring-1 has-[:checked]:ring-rose">
              <span><input type="radio" name="variantId" value={v.id} defaultChecked={i === 0} className="mr-2 accent-[var(--rose)]" />{v.label}<span className="block pl-6 text-xs text-muted">{v.servings}</span></span>
              <span className="font-semibold">{cad(v.priceCents)}</span>
            </label>
          ))}
        </div>
        {err("variantId")}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        {product.flavours.length > 0 && (
          <div className="field">
            <label htmlFor="flavour">Flavour</label>
            <select id="flavour" name="flavour" className="input">{product.flavours.map((f) => <option key={f}>{f}</option>)}</select>
          </div>
        )}
        <div className="field">
          <label htmlFor="quantity">Quantity</label>
          <input id="quantity" name="quantity" type="number" min={1} max={20} defaultValue={1} className="input" />
        </div>
      </div>
      {product.allowsInscription && (
        <div className="field">
          <label htmlFor="inscription">Inscription <span className="font-normal text-muted">(optional)</span></label>
          <input id="inscription" name="inscription" maxLength={60} className="input" placeholder="Happy birthday, Mia" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="requestedDate">Date needed</label>
          <input id="requestedDate" name="requestedDate" type="date" min={minDate} required className="input" aria-describedby="requestedDate-err" />
          {err("requestedDate")}
        </div>
        <fieldset className="field">
          <legend>Pickup or delivery</legend>
          <div className="flex gap-2">
            {(["pickup", ...(deliveryEnabled ? ["delivery"] : [])] as const).map((f) => (
              <label key={f} className="flex-1 cursor-pointer rounded-xl border border-line bg-white px-3 py-2.5 text-center capitalize has-[:checked]:border-rose has-[:checked]:ring-1 has-[:checked]:ring-rose">
                <input type="radio" name="fulfillment" value={f} checked={fulfillment === f} onChange={() => setFulfillment(f as "pickup" | "delivery")} className="sr-only" />
                {f}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {fulfillment === "delivery" && (
        <div className="field">
          <label htmlFor="deliveryAddress">Delivery address</label>
          <input id="deliveryAddress" name="deliveryAddress" className="input" autoComplete="street-address" />
          <p className="hint">Delivery fee {deliveryFee} within our service area.</p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field sm:col-span-2">
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" required autoComplete="name" className="input" aria-describedby="name-err" />
          {err("name")}
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" className="input" aria-describedby="email-err" />
          {err("email")}
        </div>
        <div className="field">
          <label htmlFor="phone">Phone / WhatsApp</label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" className="input" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="notes">Notes <span className="font-normal text-muted">(dietary needs, colours…)</span></label>
        <textarea id="notes" name="notes" className="input !min-h-[88px]" maxLength={1000} />
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">Have a promo code?</summary>
        <input name="promoCode" className="input mt-2" aria-label="Promo code" />
      </details>
      <fieldset className="grid gap-2 text-sm">
        <legend className="sr-only">Optional updates</legend>
        <label className="flex gap-3"><input type="checkbox" name="marketingEmail" className="mt-1 h-4 w-4 accent-[var(--rose)]" />Send me occasional offers by email (optional).</label>
        <label className="flex gap-3"><input type="checkbox" name="marketingWhatsapp" className="mt-1 h-4 w-4 accent-[var(--rose)]" />Send me occasional offers on WhatsApp (optional).</label>
      </fieldset>
      {state?.error && <p role="alert" className="rounded-xl bg-shell px-4 py-3 text-sm text-rose-deep">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">{pending ? "Placing order…" : "Continue to deposit"}</button>
      <p className="text-xs text-muted text-center">A {depositPct}% deposit holds your date. Final price, tax and deposit are confirmed on the next page.</p>
    </form>
  );
}
