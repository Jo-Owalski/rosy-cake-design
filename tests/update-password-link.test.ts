import { describe, expect, it } from "vitest";
import { passwordErrorMessage, readLinkParams } from "@/components/update-password-form";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";

describe("new-password page: reading the email link", () => {
  it("reads tokens put in the fragment by Supabase's default template", () => {
    const p = readLinkParams("https://www.rosycake.com/fr/auth/update-password#access_token=a1&refresh_token=r1&type=recovery");
    expect(p).toMatchObject({ accessToken: "a1", refreshToken: "r1", code: null, linkError: null });
  });
  it("reads a PKCE code and an expired-link error", () => {
    expect(readLinkParams("https://x.test/fr/auth/update-password?code=c1").code).toBe("c1");
    expect(readLinkParams("https://x.test/fr/auth/update-password#error=access_denied&error_description=Email+link+is+invalid+or+has+expired").linkError).toBe("Email link is invalid or has expired");
  });
  it("has nothing when the site's own confirm route already set the session", () => {
    expect(readLinkParams("https://x.test/fr/auth/update-password")).toEqual({ accessToken: null, refreshToken: null, code: null, linkError: null });
  });
});

describe("new-password page: errors are explained in the page language", () => {
  it("maps Supabase codes", () => {
    expect(passwordErrorMessage({ code: "same_password", message: "x" }, fr.auth)).toBe(fr.auth.samePassword);
    expect(passwordErrorMessage({ code: "weak_password" }, en.auth)).toBe(en.auth.weakPassword);
    expect(passwordErrorMessage({ name: "AuthSessionMissingError" }, fr.auth)).toBe(fr.auth.linkExpired);
    expect(passwordErrorMessage(new Error("Other"), fr.auth)).toBe("Other");
  });
});
