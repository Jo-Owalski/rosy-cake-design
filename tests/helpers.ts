import { Store } from "@/lib/db/store";
import { seedState } from "@/fixtures/seed";
import { addDays, localDate } from "@/lib/domain/dates";

export const NOW = new Date("2027-03-02T17:00:00Z"); // Tuesday 10:00 in Calgary
export function freshStore() {
  return new Store(seedState(NOW));
}
/** Next open weekday (Tue–Sat) at least `days` ahead. */
export function openDate(days: number) {
  let d = addDays(localDate(NOW), days);
  while ([0, 1].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = addDays(d, 1);
  return d;
}
export const baseOrder = (date: string) => ({
  productId: "prd_vanilla",
  variantId: "var_vanilla_6",
  quantity: 1,
  requestedDate: date,
  fulfillment: "pickup" as const,
  name: "Test Customer",
  email: "test@example.com",
});
