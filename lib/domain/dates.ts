/** Business dates are local calendar dates (YYYY-MM-DD) in America/Edmonton. */
export const BUSINESS_TZ = "America/Edmonton";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Today's calendar date in Calgary for a given instant. */
export function localDate(now: Date = new Date(), tz = BUSINESS_TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function formatLocalDate(date: string): string {
  return new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

export type DateCheck = { ok: true } | { ok: false; reason: string };

/** Lead time, opening days and blocked dates are all owner-configurable settings. */
export function checkRequestedDate(
  requested: string,
  opts: { leadTimeDays: number; closedWeekdays: number[]; blockedDates: string[]; maxDaysAhead: number; now?: Date },
): DateCheck {
  if (!isIsoDate(requested)) return { ok: false, reason: "Choose a valid date." };
  const today = localDate(opts.now);
  const ahead = daysBetween(today, requested);
  if (ahead < opts.leadTimeDays) return { ok: false, reason: `Please allow at least ${opts.leadTimeDays} days' notice.` };
  if (ahead > opts.maxDaysAhead) return { ok: false, reason: "That date is too far ahead to book online." };
  if (opts.closedWeekdays.includes(weekday(requested))) return { ok: false, reason: "We are closed on that day." };
  if (opts.blockedDates.includes(requested)) return { ok: false, reason: "That date is unavailable." };
  return { ok: true };
}

/** UTC instant for a wall-clock time on a business-local date (DST-aware). */
export function localDateTimeToIso(date: string, time = "00:00:00", tz = BUSINESS_TZ): string {
  const guess = new Date(`${date}T${time}Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(guess).map((p) => [p.type, p.value]));
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(guess.getTime() - (asLocal - guess.getTime())).toISOString();
}
