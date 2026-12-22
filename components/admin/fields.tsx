"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * Dollars with a "$" prefix and cents. The server converts to integer cents (dollarsToCents);
 * this only helps typing (decimal keyboard, two decimals).
 */
export function MoneyInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>$</span>
      <Input inputMode="decimal" pattern="^\d+([.,]\d{1,2})?$" className={cn("pl-7 tabular-nums", className)} {...props} />
    </div>
  );
}

/** Number with a "%" suffix (deposit, tax, discount). */
export function PercentInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <Input type="number" inputMode="decimal" step="0.01" min={0} max={100} className={cn("pr-8 tabular-nums", className)} {...props} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>%</span>
    </div>
  );
}

/** Yes/no setting as a switch with its label (posts "on" when checked, like a checkbox). */
export function SwitchField({ name, label, hint, defaultChecked, className, idPrefix = "" }: { name: string; label: React.ReactNode; hint?: string; defaultChecked?: boolean; className?: string; idPrefix?: string }) {
  const id = `sw-${idPrefix}${name}`;
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <Switch id={id} name={name} defaultChecked={defaultChecked} className="mt-0.5" aria-describedby={hint ? `${id}-hint` : undefined} />
      <div className="grid gap-0.5">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium leading-snug">{label}</label>
        {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

/** Submit button that is disabled and shows a spinner only while its own form is submitting. */
export function SubmitButton({ children, className, variant, size, disabled, "aria-label": ariaLabel }: { children: React.ReactNode; className?: string; variant?: React.ComponentProps<typeof Button>["variant"]; size?: React.ComponentProps<typeof Button>["size"]; disabled?: boolean; "aria-label"?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending || undefined} aria-label={ariaLabel} className={className} variant={variant} size={size}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

/** Form footer: primary action on the right (secondary actions before it). */
export function FormActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center justify-end gap-2 sm:col-span-2 md:col-span-full", className)}>{children}</div>;
}

/** Discount type as a segmented choice; the value shows % or $ to match. */
export function DiscountFields({ labels }: { labels: { type: string; percent: string; fixed: string; value: string } }) {
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{labels.type}</legend>
        <div className="inline-flex rounded-md border border-input p-0.5">
          {(["percent", "fixed"] as const).map((k) => (
            <label key={k} className="flex-1 cursor-pointer rounded px-3 py-1.5 text-center text-sm has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "percent" ? labels.percent : labels.fixed}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <label htmlFor="pv" className="text-sm font-medium">{labels.value}</label>
        {kind === "percent" ? <PercentInput id="pv" name="value" required min={1} /> : <MoneyInput id="pv" name="value" required />}
      </div>
    </>
  );
}
