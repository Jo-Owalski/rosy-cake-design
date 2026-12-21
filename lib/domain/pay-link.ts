import { hmacHex, safeEqual } from "./tokens";

/**
 * Stable "Pay now" links for payment reminders (email and WhatsApp button). The link carries the
 * order id and an expiry, signed with SESSION_SECRET; it never contains an amount. Opening it
 * creates a fresh checkout for exactly what is due at that moment (computed on the server), or
 * shows that nothing is due. A raw Stripe Checkout URL is never sent: those expire within a day.
 */
export const PAY_LINK_DAYS = 30;

export function signPayToken(secret: string, orderId: string, now = new Date(), days = PAY_LINK_DAYS): string {
  const exp = Math.floor(now.getTime() / 1000) + days * 86_400;
  return `${orderId}.${exp}.${hmacHex(secret, `pay:${orderId}:${exp}`).slice(0, 32)}`;
}

export function verifyPayToken(secret: string, token: string, now = new Date()): { orderId: string } | { error: "invalid" | "expired" } {
  const m = /^([A-Za-z0-9_-]{1,80})\.(\d{9,12})\.([a-f0-9]{32})$/.exec(token);
  if (!m) return { error: "invalid" };
  const [, orderId, expStr, mac] = m;
  if (!safeEqual(mac, hmacHex(secret, `pay:${orderId}:${expStr}`).slice(0, 32))) return { error: "invalid" };
  if (Number(expStr) * 1000 < now.getTime()) return { error: "expired" };
  return { orderId };
}
