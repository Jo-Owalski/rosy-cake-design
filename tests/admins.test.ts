import { describe, expect, it } from "vitest";
import { assertAdminChange, assertCanInvite, normalizeAdminEmail, type AdminAccount } from "@/lib/services/admins";

const acc = (over: Partial<AdminAccount>): AdminAccount => ({ userId: "u", email: "x@example.com", role: "owner", active: true, protected: false, confirmed: true, lastSignInAt: null, invitedAt: null, ...over });
const owner = acc({ userId: "owner", email: "feussilassi@gmail.com", protected: true });
const hello = acc({ userId: "hello", email: "hello@rosycake.com" });
const rose = acc({ userId: "rose", email: "roseed237@gmail.com" });

describe("admin management rules (also enforced by database triggers)", () => {
  it("the protected owner can never be removed or deactivated, by anyone, even themselves", () => {
    for (const actor of ["owner", "hello"]) {
      expect(() => assertAdminChange([owner, hello, rose], "owner", "remove", actor)).toThrow(/protected owner/);
      expect(() => assertAdminChange([owner, hello, rose], "owner", "deactivate", actor)).toThrow(/protected owner/);
    }
  });
  it("other admins can be deactivated, reactivated and removed", () => {
    expect(assertAdminChange([owner, hello, rose], "hello", "deactivate", "owner").email).toBe("hello@rosycake.com");
    expect(assertAdminChange([owner, { ...hello, active: false }], "hello", "reactivate", "owner").email).toBe("hello@rosycake.com");
    expect(assertAdminChange([owner, hello], "hello", "remove", "hello").email).toBe("hello@rosycake.com"); // owner stays active
  });
  it("the last active admin cannot remove or deactivate themselves", () => {
    const only = [hello, { ...rose, active: false }];
    expect(() => assertAdminChange(only, "hello", "remove", "hello")).toThrow(/At least one active admin/);
    expect(() => assertAdminChange(only, "hello", "deactivate", "rose")).toThrow(/At least one active admin/);
  });
  it("unknown admin, duplicate invite and invalid email are refused", () => {
    expect(() => assertAdminChange([owner], "nobody", "remove", "owner")).toThrow(/not found/);
    expect(() => assertCanInvite([owner, hello], normalizeAdminEmail(" Hello@RosyCake.com "))).toThrow(/already an admin/);
    expect(() => normalizeAdminEmail("not-an-email")).toThrow(/valid email/);
    expect(normalizeAdminEmail(" New.Admin@Example.com ")).toBe("new.admin@example.com");
  });
});
