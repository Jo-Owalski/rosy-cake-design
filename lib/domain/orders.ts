export const ORDER_STATUSES = [
  "requested",
  "quoted",
  "awaiting_deposit",
  "confirmed",
  "in_production",
  "ready",
  "fulfilled",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["unpaid", "partial", "paid", "refunded", "disputed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  requested: "Requested",
  quoted: "Quote sent",
  awaiting_deposit: "Awaiting deposit",
  confirmed: "Confirmed",
  in_production: "In production",
  ready: "Ready",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};

/** Default permitted transitions. Owner overrides are audited (see WORKFLOWS.md). */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  requested: ["quoted", "awaiting_deposit", "cancelled"],
  quoted: ["quoted", "awaiting_deposit", "cancelled"],
  awaiting_deposit: ["confirmed", "cancelled"],
  confirmed: ["in_production", "cancelled"],
  in_production: ["ready", "cancelled"],
  ready: ["fulfilled"],
  fulfilled: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: OrderStatus): OrderStatus[] {
  return TRANSITIONS[from];
}
