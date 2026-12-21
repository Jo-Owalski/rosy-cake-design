"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Keep digits only, drop a leading country code 1, cap at 10. */
function digitsOf(value: string): string {
  // Canadian area codes never start with 0 or 1, so a leading 1 (the country code) or 0 is dropped.
  return value.replace(/\D/g, "").replace(/^[01]+/, "").slice(0, 10);
}

function format(d: string): string {
  if (d.length <= 3) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/**
 * Canadian phone field (owner decision 2026-12-21): a fixed "+1" prefix with the Canadian flag
 * that cannot be edited, digits only, formatted as (403) 555-0123 while typing. The server
 * accepts the formatted value and checks it is a valid Canadian number (normalizeCanadianPhone).
 */
export function PhoneInput({ id, name, defaultValue, required, className, prefixLabel, ...rest }: Omit<React.ComponentProps<"input">, "type" | "onChange" | "value"> & { prefixLabel: string }) {
  const [value, setValue] = useState(() => format(digitsOf(String(defaultValue ?? ""))));
  const prefixId = `${id}-prefix`;
  return (
    <div className={cn("flex h-9 w-full min-w-0 items-stretch overflow-hidden rounded-md border border-input bg-card shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-[input[aria-invalid=true]]:border-destructive", className)}>
      <span id={prefixId} className="flex shrink-0 items-center gap-1.5 border-r border-input bg-muted/60 px-2.5 text-sm text-muted-foreground select-none">
        <span aria-hidden>🇨🇦</span>
        <span aria-hidden>+1</span>
        <span className="sr-only">{prefixLabel}</span>
      </span>
      <input
        {...rest}
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        required={required}
        value={value}
        onChange={(e) => setValue(format(digitsOf(e.target.value)))}
        placeholder="(403) 555-0123"
        pattern="^\(?\d{3}\)? ?\d{3}-?\d{4}$"
        maxLength={14}
        aria-describedby={[prefixId, rest["aria-describedby"]].filter(Boolean).join(" ")}
        className="w-full min-w-0 bg-transparent px-3 text-sm tabular-nums outline-none placeholder:text-muted-foreground/70"
      />
    </div>
  );
}
