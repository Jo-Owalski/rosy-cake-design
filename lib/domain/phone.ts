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

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/**
 * Form fields shared by the checkout, custom request and admin manual order: a required
 * contact phone and the WhatsApp number the system writes to. "Same as phone" is ticked by
 * default; when unticked the WhatsApp number is required. Messages are translated by errors.ts.
 */
export const phoneFormFields = {
  phone: z.string().trim().min(1, "Enter a phone number.").max(30).refine((v) => !v || !!normalizePhone(v), "Enter a valid phone number."),
  whatsappSame: z.literal("on").optional(),
  whatsapp: z.preprocess((v) => (typeof v === "string" ? v.trim() : undefined), z.string().max(30).optional()),
};

export function refineWhatsapp(d: { whatsappSame?: "on"; whatsapp?: string }, ctx: z.RefinementCtx) {
  if (d.whatsappSame === "on") return;
  if (!d.whatsapp) ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "Enter your WhatsApp number, or tick “My WhatsApp number is the same as my phone”." });
  else if (!normalizePhone(d.whatsapp)) ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "Enter a valid WhatsApp number." });
}

/** The raw WhatsApp value to store: the phone when "same as phone" is ticked. */
export function whatsappInput(d: { phone?: string; whatsappSame?: "on"; whatsapp?: string }): string | undefined {
  return d.whatsappSame === "on" ? d.phone : d.whatsapp || undefined;
}

/** Click-to-chat link for a WhatsApp number in E.164 (wa.me takes the digits only). */
export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, "")}`;
}
