import { applyBps, type Cents } from "./money";

export interface Promotion {
  id: string;
  name: string;
  code: string | null;
  kind: "fixed" | "percent";
  /** cents for fixed, bps for percent */
  value: number;
  startsAt: string | null;
  endsAt: string | null;
  minSpendCents: Cents;
  eligibleProductIds: string[]; // empty = all
  usageLimit: number | null;
  usageCount: number;
  active: boolean;
  showOnStorefront: boolean;
}

export type PromoResult = { ok: true; discountCents: Cents } | { ok: false; reason: string };

export function evaluatePromotion(
  promo: Promotion,
  lines: { productId: string; lineTotalCents: Cents }[],
  now: Date = new Date(),
): PromoResult {
  if (!promo.active) return { ok: false, reason: "This promotion is not active." };
  if (promo.startsAt && now < new Date(promo.startsAt)) return { ok: false, reason: "This promotion has not started yet." };
  if (promo.endsAt && now > new Date(promo.endsAt)) return { ok: false, reason: "This promotion has expired." };
  if (promo.usageLimit !== null && promo.usageCount >= promo.usageLimit) return { ok: false, reason: "This promotion is no longer available." };
  const eligible = promo.eligibleProductIds.length
    ? lines.filter((l) => promo.eligibleProductIds.includes(l.productId))
    : lines;
  const base = eligible.reduce((s, l) => s + l.lineTotalCents, 0);
  if (base === 0) return { ok: false, reason: "No eligible items for this promotion." };
  const subtotal = lines.reduce((s, l) => s + l.lineTotalCents, 0);
  if (subtotal < promo.minSpendCents) return { ok: false, reason: "Minimum spend not reached." };
  const raw = promo.kind === "fixed" ? promo.value : applyBps(base, promo.value);
  return { ok: true, discountCents: Math.min(raw, base) };
}
