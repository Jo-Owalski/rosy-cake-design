import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WhatsAppLogo } from "@/components/brand/whatsapp-logo";

describe("WhatsApp logo", () => {
  it("is the official glyph in WhatsApp green, decorative unless titled", () => {
    const html = renderToStaticMarkup(createElement(WhatsAppLogo));
    expect(html).toContain('fill="#25D366"');
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain("M17.472 14.382");
    expect(html).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(createElement(WhatsAppLogo, { mono: true, title: "WhatsApp" }))).toMatch(/fill="currentColor".*aria-label="WhatsApp"|aria-label="WhatsApp".*fill="currentColor"/);
  });
});
