import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Normalize to E.164; Canadian numbers assumed when no country code is given. */
export function normalizePhone(input: string, defaultCountry: "CA" = "CA"): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}
