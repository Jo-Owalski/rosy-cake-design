import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PasswordInput } from "@/components/ui/password-input";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";

describe("password field with show/hide button", () => {
  it("starts hidden, with an accessible toggle labelled in the page language", () => {
    const html = renderToStaticMarkup(createElement(PasswordInput, { id: "password", autoComplete: "current-password", showLabel: fr.auth.showPassword, hideLabel: fr.auth.hidePassword }));
    expect(html).toContain('type="password"');
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toContain('aria-label="Afficher le mot de passe"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('type="button"');
    expect(en.auth.showPassword).toBe("Show password");
  });
});
