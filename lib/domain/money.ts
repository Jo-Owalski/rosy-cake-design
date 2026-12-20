/** All money is integer CAD cents; all rates are basis points (1% = 100 bps). */
export type Cents = number;

export function assertCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new Error(`Money must be integer cents, got ${value}`);
  return value;
}

/** Round half up on a bps application, kept in integers. */
export function applyBps(amount: Cents, bps: number): Cents {
  assertCents(amount);
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) throw new Error(`Invalid bps ${bps}`);
  return Math.floor((amount * bps + 5_000) / 10_000);
}

export function depositSplit(total: Cents, depositBps: number): { deposit: Cents; balance: Cents } {
  const deposit = applyBps(total, depositBps);
  return { deposit, balance: total - deposit };
}

const formatter = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
export function formatCAD(cents: Cents): string {
  return formatter.format(cents / 100);
}

export function dollarsToCents(input: string): Cents {
  const clean = input.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) throw new Error("Enter an amount like 85 or 85.50");
  const [whole, frac = ""] = clean.split(".");
  return assertCents(Number(whole) * 100 + Number(frac.padEnd(2, "0")));
}
