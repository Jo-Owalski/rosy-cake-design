import { describe, expect, it } from "vitest";
import { PUBLIC_CREDENTIAL_FIELDS, readCredential, setCredential } from "@/lib/services/credentials";
import { freshStore } from "./helpers";

const master = Buffer.alloc(32, 7).toString("base64");

describe("integration settings that are not secret", () => {
  it("the sender address and Meta ids are shown in clear; API keys are not", () => {
    expect(PUBLIC_CREDENTIAL_FIELDS).toEqual(expect.arrayContaining(["EMAIL_FROM", "META_PHONE_NUMBER_ID", "META_WABA_ID"]));
    expect(PUBLIC_CREDENTIAL_FIELDS).not.toContain("RESEND_API_KEY");
    expect(PUBLIC_CREDENTIAL_FIELDS).not.toContain("STRIPE_SECRET_KEY");
  });
  it("EMAIL_FROM must look like Name <address@domain> (or a plain address)", () => {
    const s = structuredClone(freshStore().read((x) => x)) as Parameters<typeof setCredential>[0];
    expect(() => setCredential(s, "resend", "EMAIL_FROM", "bonjour rosycake", master, "owner")).toThrow(/Name <address@domain>/);
    setCredential(s, "resend", "EMAIL_FROM", "Rosy Cake Design <bonjour@rosycake.com>", master, "owner");
    expect(readCredential(s, "EMAIL_FROM", master)).toBe("Rosy Cake Design <bonjour@rosycake.com>");
    setCredential(s, "resend", "EMAIL_FROM", "bonjour@rosycake.com", master, "owner");
    expect(() => setCredential(s, "meta", "META_PHONE_NUMBER_ID", "abc123", master, "owner")).toThrow(/digits only/);
  });
});

import { formatSender } from "@/lib/providers/email";
describe("sender shown in the inbox", () => {
  it("a bare address gets the business name, a full sender is kept", () => {
    expect(formatSender("hello@rosycake.com")).toBe("Rosy Cake Design <hello@rosycake.com>");
    expect(formatSender("hello@rosycake.com", "Rosy Cake Design")).toBe("Rosy Cake Design <hello@rosycake.com>");
    expect(formatSender("Bonjour <hello@rosycake.com>", "Rosy Cake Design")).toBe("Bonjour <hello@rosycake.com>");
    expect(formatSender("hello@rosycake.com", "Rosy, Cake <x>")).toBe('"Rosy, Cake x" <hello@rosycake.com>');
  });
});
