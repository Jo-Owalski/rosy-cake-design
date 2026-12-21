import { hmacHex } from "@/lib/domain/tokens";
import type { CheckoutRequest, PaymentProvider } from "./types";

/** Never charges. The session id is a signed payload so the mock "paid" step cannot be forged. */
export function signMockSession(secret: string, orderId: string, amountCents: number, exp: number) {
  const payload = Buffer.from(JSON.stringify({ orderId, amountCents, exp })).toString("base64url");
  return `mock_${payload}.${hmacHex(secret, payload).slice(0, 32)}`;
}

export function verifyMockSession(secret: string, sessionId: string, now = Date.now()) {
  const m = /^mock_([^.]+)\.([a-f0-9]{32})$/.exec(sessionId);
  if (!m || hmacHex(secret, m[1]).slice(0, 32) !== m[2]) return null;
  const data = JSON.parse(Buffer.from(m[1], "base64url").toString()) as { orderId: string; amountCents: number; exp: number };
  if (data.exp < now) return null;
  return data;
}

export function mockPaymentProvider(secret: string, appUrl: string): PaymentProvider {
  return {
    name: "mock",
    async createCheckoutSession(req: CheckoutRequest) {
      const sessionId = signMockSession(secret, req.orderId, req.amountCents, Date.now() + 30 * 60_000);
      const url = `${appUrl}/${req.locale ?? "en"}/checkout/mock?session=${encodeURIComponent(sessionId)}&return=${encodeURIComponent(req.successUrl)}`;
      return { url, sessionId };
    },
    // Nothing leaves the app: a deterministic id per attempt keeps the ledger idempotent.
    async refund(req) {
      return { id: `mock_re_${hmacHex(secret, req.idempotencyKey).slice(0, 16)}` };
    },
  };
}
