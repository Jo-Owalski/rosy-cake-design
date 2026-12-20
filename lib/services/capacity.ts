import type { DbState } from "@/lib/db/types";
import { DomainError, newId } from "./common";

export function unitsBooked(s: Readonly<DbState>, date: string, now: Date): number {
  return s.reservations
    .filter((r) => r.date === date && !r.released && (r.expiresAt === null || new Date(r.expiresAt) > now))
    .reduce((sum, r) => sum + r.units, 0);
}

/** Must be called inside a store transaction: check-and-insert is atomic. */
export function reserveCapacity(s: DbState, input: { orderId: string; date: string; units: number; holdMinutes: number | null; now: Date }) {
  const booked = unitsBooked(s, input.date, input.now);
  if (booked + input.units > s.settings.dailyCapacity) {
    throw new DomainError("That date is fully booked. Please choose another date.", "capacity");
  }
  const reservation = {
    id: newId("res"),
    orderId: input.orderId,
    date: input.date,
    units: input.units,
    expiresAt: input.holdMinutes === null ? null : new Date(input.now.getTime() + input.holdMinutes * 60_000).toISOString(),
    released: false,
  };
  s.reservations.push(reservation);
  return reservation;
}

export function releaseCapacity(s: DbState, orderId: string) {
  for (const r of s.reservations) if (r.orderId === orderId) r.released = true;
}

/** Turn a hold into a firm booking. Returns false if the hold expired and the slot is gone. */
export function firmUpCapacity(s: DbState, orderId: string, now: Date): boolean {
  const res = s.reservations.find((r) => r.orderId === orderId && !r.released);
  if (!res) return false;
  if (res.expiresAt === null) return true;
  if (new Date(res.expiresAt) > now) {
    res.expiresAt = null;
    return true;
  }
  // Hold expired: only re-book if capacity is still free (never overbook).
  res.released = true;
  const booked = unitsBooked(s, res.date, now);
  if (booked + res.units > s.settings.dailyCapacity) return false;
  s.reservations.push({ ...res, id: newId("res"), expiresAt: null, released: false });
  return true;
}
