import { applyBps, depositSplit, type Cents } from "./money";

export interface PricedLine {
  productId: string;
  variantId: string | null;
  name: string;
  unitPriceCents: Cents;
  quantity: number;
  lineTotalCents: Cents;
}

export interface Totals {
  subtotalCents: Cents;
  discountCents: Cents;
  deliveryCents: Cents;
  taxCents: Cents;
  totalCents: Cents;
  depositCents: Cents;
  balanceCents: Cents;
}

export function lineTotal(unitPriceCents: Cents, quantity: number): Cents {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) throw new Error("Invalid quantity");
  return unitPriceCents * quantity;
}

/** GST (5% in Alberta by default) applied after discount, on goods and delivery. Rate is a setting. */
export function computeTotals(input: {
  lines: PricedLine[];
  discountCents?: Cents;
  deliveryCents?: Cents;
  taxBps: number;
  depositBps: number;
}): Totals {
  const subtotalCents = input.lines.reduce((s, l) => s + l.lineTotalCents, 0);
  const discountCents = Math.min(input.discountCents ?? 0, subtotalCents);
  const deliveryCents = input.deliveryCents ?? 0;
  const taxable = subtotalCents - discountCents + deliveryCents;
  const taxCents = applyBps(taxable, input.taxBps);
  const totalCents = taxable + taxCents;
  const { deposit, balance } = depositSplit(totalCents, input.depositBps);
  return { subtotalCents, discountCents, deliveryCents, taxCents, totalCents, depositCents: deposit, balanceCents: balance };
}
