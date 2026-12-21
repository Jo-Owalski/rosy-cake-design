import { parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";

/**
 * Normalize to E.164. Without a "+" the number is read as North American (+1: Canada and
 * the US); international numbers are accepted when written with their "+" country code.
 */
export function normalizePhone(input: string, defaultCountry: "CA" = "CA"): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const parsed = parsePhoneNumberFromString(raw, defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

/**
 * Forms accept Canadian numbers only (owner decision 2026-12-21): the country code is fixed to +1
 * and the 10 digits must be a valid Canadian number (area code in Canada). Formatting characters
 * are ignored; a leading 1 or +1 is allowed. Returns E.164 (+1XXXXXXXXXX) or null.
 * Inbound WhatsApp numbers are not passed through this (customers may write from abroad).
 */
export function normalizeCanadianPhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  const parsed = parsePhoneNumberFromString(`+1${digits}`);
  if (!parsed || !parsed.isValid() || parsed.country !== "CA") return null;
  return parsed.number;
}

/** (403) 555-0123 from E.164 or digits, for display and to pre-fill the +1 field. */
export function formatCanadianPhone(value: string | null | undefined): string {
  let d = (value ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (d.length !== 10) return value ?? "";
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/**
 * Form fields shared by the checkout, custom request and admin manual order: a required
 * contact phone and the WhatsApp number the system writes to. "Same as phone" is ticked by
 * default; when unticked the WhatsApp number is required. Messages are translated by errors.ts.
 */
export const phoneFormFields = {
  phone: z.string().trim().min(1, "Enter a phone number.").max(30).refine((v) => !v || !!normalizeCanadianPhone(v), "Enter a valid Canadian phone number (10 digits)."),
  whatsappSame: z.literal("on").optional(),
  whatsapp: z.preprocess((v) => (typeof v === "string" ? v.trim() : undefined), z.string().max(30).optional()),
};

export function refineWhatsapp(d: { whatsappSame?: "on"; whatsapp?: string }, ctx: z.RefinementCtx) {
  if (d.whatsappSame === "on") return;
  if (!d.whatsapp) ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "Enter your WhatsApp number, or tick “My WhatsApp number is the same as my phone”." });
  else if (!normalizeCanadianPhone(d.whatsapp)) ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "Enter a valid Canadian WhatsApp number (10 digits)." });
}

/** The raw WhatsApp value to store: the phone when "same as phone" is ticked. */
export function whatsappInput(d: { phone?: string; whatsappSame?: "on"; whatsapp?: string }): string | undefined {
  const v = d.whatsappSame === "on" ? d.phone : d.whatsapp || undefined;
  return v ? (normalizeCanadianPhone(v) ?? v) : undefined;
}

/** The contact phone as E.164 (+1…) once validated by phoneFormFields. */
export function phoneInput(phone: string | undefined): string | undefined {
  return phone ? (normalizeCanadianPhone(phone) ?? phone) : undefined;
}

/** Click-to-chat link for a WhatsApp number in E.164 (wa.me takes the digits only). */
export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, "")}`;
}
