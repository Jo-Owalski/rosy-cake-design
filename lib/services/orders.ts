import type { DataStore as Store } from "@/lib/db/store";
import type { Locale } from "@/lib/i18n/config";
import type { DbState, Order, OrderMedia, Quote } from "@/lib/db/types";
import { checkRequestedDate, addDays, localDate } from "@/lib/domain/dates";
import { canTransition, type OrderStatus } from "@/lib/domain/orders";
import { computeTotals, lineTotal, type PricedLine } from "@/lib/domain/pricing";
import { evaluatePromotion } from "@/lib/domain/promotions";
import { newToken } from "@/lib/domain/tokens";
import { derivePaymentStatus } from "@/lib/domain/payments";
import { audit, DomainError, newId } from "./common";
import { recordConsent, upsertContact } from "./contacts";
import { releaseCapacity, reserveCapacity } from "./capacity";
import { scheduleOrderReminders, suppressOrderReminders } from "./reminders";

export interface OrderLineInput {
  productId: string;
  variantId: string;
  quantity: number;
  flavour?: string;
  inscription?: string;
}

export interface StandardOrderInput {
  /** Cart lines (Commerce-style multi-item checkout). */
  lines?: OrderLineInput[];
  /** Single-item shortcut (product page "order now"). */
  productId?: string;
  variantId?: string;
  quantity?: number;
  flavour?: string;
  inscription?: string;
  requestedDate: string;
  fulfillment: "pickup" | "delivery";
  deliveryAddress?: string;
  name: string;
  phone?: string;
  /** WhatsApp number given in this request (the phone when "same as my phone" is ticked). */
  whatsapp?: string;
  email?: string;
  notes?: string;
  promoCode?: string;
  marketingEmail?: boolean;
  marketingWhatsapp?: boolean;
  /** Language of the storefront the customer used. */
  locale?: Locale;
  source?: Order["source"];
}

export function serviceOf(s: Readonly<DbState>, categorySlug: string) {
  return s.categories.find((c) => c.slug === categorySlug)?.service ?? "standard";
}

function nextOrderNumber(s: DbState) {
  s.orderSeq += 1;
  return `RCD-${s.orderSeq}`;
}

function baseOrder(s: DbState, partial: Partial<Order> & Pick<Order, "kind" | "contactId" | "requestedDate">, tokenHash: string, now: Date): Order {
  const iso = now.toISOString();
  return {
    id: newId("ord"),
    number: nextOrderNumber(s),
    source: "website",
    status: "requested",
    paymentStatus: "unpaid",
    fulfillment: "pickup",
    deliveryAddress: null,
    description: "",
    dietaryNotes: "",
    guestCount: null,
    items: [],
    media: [],
    quotes: [],
    totals: null,
    depositDueAt: null,
    balanceDueDate: null,
    promotionId: null,
    trackingTokenHash: tokenHash,
    needsReconciliation: false,
    createdAt: iso,
    updatedAt: iso,
    history: [],
    ...partial,
  };
}

/** Server is authoritative for price, date, capacity and discount. Returns the one-time tracking token. */
export async function createStandardOrder(store: Store, input: StandardOrderInput, now = new Date()) {
  return store.tx((s) => {
    const requested: OrderLineInput[] = input.lines?.length
      ? input.lines
      : [{ productId: input.productId ?? "", variantId: input.variantId ?? "", quantity: input.quantity ?? 1, flavour: input.flavour, inscription: input.inscription }];
    if (requested.length > 20) throw new DomainError("Too many items in one order.");
    if (input.fulfillment === "delivery" && (!s.settings.deliveryEnabled || !input.deliveryAddress?.trim()))
      throw new DomainError("Delivery needs an address (or choose pickup).", "invalid", "deliveryAddress");
    const priced: { line: PricedLine; item: Order["items"][number]; units: number; leadTime: number; depositBps: number }[] = [];
    for (const r of requested) {
      const product = s.products.find((p) => p.id === r.productId && p.published);
      if (!product || product.pricing !== "fixed") throw new DomainError("This item is not available to order online.");
      const variant = product.variants.find((v) => v.id === r.variantId);
      if (!variant) throw new DomainError("Choose a valid size.");
      if (r.flavour && !product.flavours.includes(r.flavour)) throw new DomainError("Choose a valid flavour.");
      if (r.inscription && !product.allowsInscription) throw new DomainError("This item does not take an inscription.");
      if (r.inscription && r.inscription.length > 60) throw new DomainError("Keep the inscription under 60 characters.");
      const line: PricedLine = {
        productId: product.id,
        variantId: variant.id,
        name: product.name,
        unitPriceCents: variant.priceCents,
        quantity: r.quantity,
        lineTotalCents: lineTotal(variant.priceCents, r.quantity),
      };
      priced.push({
        line,
        item: { ...line, variantLabel: variant.label, flavour: r.flavour ?? null, inscription: r.inscription?.trim() || null },
        units: product.capacityUnits * r.quantity,
        leadTime: product.leadTimeDays ?? s.settings.defaultLeadTimeDays,
        depositBps: product.depositBps ?? s.settings.defaultDepositBps,
      });
    }
    // The strictest rule wins across the cart: longest lead time, highest deposit.
    const date = checkRequestedDate(input.requestedDate, {
      leadTimeDays: Math.max(...priced.map((p) => p.leadTime)),
      closedWeekdays: s.settings.closedWeekdays,
      blockedDates: s.settings.blockedDates,
      maxDaysAhead: s.settings.maxDaysAhead,
      now,
    });
    if (!date.ok) throw new DomainError(date.reason, "date");
    const lines = priced.map((p) => p.line);

    let discountCents = 0;
    let promotionId: string | null = null;
    if (input.promoCode?.trim()) {
      const promo = s.promotions.find((p) => p.code?.toLowerCase() === input.promoCode!.trim().toLowerCase());
      if (!promo) throw new DomainError("That promo code is not valid.", "promo");
      const result = evaluatePromotion(promo, lines, now);
      if (!result.ok) throw new DomainError(result.reason, "promo");
      promo.usageCount += 1; // atomic inside the transaction
      discountCents = result.discountCents;
      promotionId = promo.id;
    }
    const depositBps = Math.max(...priced.map((p) => p.depositBps));
    const totals = computeTotals({
      lines,
      discountCents,
      deliveryCents: input.fulfillment === "delivery" ? s.settings.deliveryFeeCents : 0,
      taxBps: s.settings.taxBps,
      depositBps,
    });

    const contact = upsertContact(s, { name: input.name, phone: input.phone, whatsapp: input.whatsapp, email: input.email, locale: input.locale });
    if (input.marketingEmail && contact.email) recordConsent(s, contact.id, "email", true, "website order form", "unticked-by-default checkbox");
    if (input.marketingWhatsapp && contact.whatsappE164) recordConsent(s, contact.id, "whatsapp", true, "website order form", "unticked-by-default checkbox");

    const { token, hash } = newToken();
    const order = baseOrder(
      s,
      {
        kind: "standard",
        source: input.source ?? "website",
        locale: input.locale ?? contact.preferredLocale ?? "en",
        contactId: contact.id,
        requestedDate: input.requestedDate,
        status: "awaiting_deposit",
        fulfillment: input.fulfillment,
        deliveryAddress: input.fulfillment === "delivery" ? input.deliveryAddress!.trim() : null,
        description: input.notes?.trim() ?? "",
        items: priced.map((p) => p.item),
        totals,
        promotionId,
        depositDueAt: new Date(now.getTime() + s.settings.holdMinutes * 60_000).toISOString(),
        balanceDueDate: addDays(input.requestedDate, -s.settings.balanceDueDaysBefore),
        history: [{ at: now.toISOString(), actor: "customer", event: "Order placed online" }],
      },
      hash,
      now,
    );
    reserveCapacity(s, { orderId: order.id, date: input.requestedDate, units: priced.reduce((n, p) => n + p.units, 0), holdMinutes: s.settings.holdMinutes, now });
    if (promotionId) s.redemptions.push({ promotionId, orderId: order.id, at: now.toISOString() });
    s.orders.push(order);
    return { orderId: order.id, number: order.number, token };
  });
}

export interface RequestInput {
  locale?: Locale;
  kind: "custom" | "catering";
  requestedDate: string;
  name: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  description: string;
  dietaryNotes?: string;
  guestCount?: number;
  fulfillment: "pickup" | "delivery";
  deliveryAddress?: string;
  media: Omit<OrderMedia, "id">[];
  marketingEmail?: boolean;
  source?: Order["source"];
}

/** Custom cake / catering request: description alone is enough; photos optional. */
export async function createRequest(store: Store, input: RequestInput, now = new Date()) {
  return store.tx((s) => {
    if (input.description.trim().length < 10) throw new DomainError("Tell us a little more about what you have in mind.", "invalid", "description");
    // Same delivery rule as checkout; the fee is added by the server when the quote is priced.
    if (input.fulfillment === "delivery" && !s.settings.deliveryEnabled) throw new DomainError("Delivery is not offered at the moment. Choose pickup.", "invalid", "fulfillment");
    if (input.fulfillment === "delivery" && !input.deliveryAddress?.trim()) throw new DomainError("Delivery needs an address (or choose pickup).", "invalid", "deliveryAddress");
    const product = s.products.find((p) => serviceOf(s, p.category) === input.kind);
    const date = checkRequestedDate(input.requestedDate, {
      leadTimeDays: product?.leadTimeDays ?? s.settings.defaultLeadTimeDays,
      closedWeekdays: s.settings.closedWeekdays,
      blockedDates: s.settings.blockedDates,
      maxDaysAhead: 540,
      now,
    });
    if (!date.ok) throw new DomainError(date.reason, "date", "requestedDate");
    const contact = upsertContact(s, { name: input.name, phone: input.phone, whatsapp: input.whatsapp, email: input.email, locale: input.locale });
    if (input.marketingEmail && contact.email) recordConsent(s, contact.id, "email", true, "website request form", "unticked-by-default checkbox");
    const { token, hash } = newToken();
    const order = baseOrder(
      s,
      {
        kind: input.kind,
        source: input.source ?? "website",
        locale: input.locale ?? contact.preferredLocale ?? "en",
        contactId: contact.id,
        requestedDate: input.requestedDate,
        fulfillment: input.fulfillment,
        deliveryAddress: input.fulfillment === "delivery" ? input.deliveryAddress?.trim() || null : null,
        description: input.description.trim(),
        dietaryNotes: input.dietaryNotes?.trim() ?? "",
        guestCount: input.guestCount ?? null,
        media: input.media.map((m) => ({ ...m, id: newId("med") })),
        history: [{ at: now.toISOString(), actor: "customer", event: `Request submitted with ${input.media.length} photo(s)` }],
      },
      hash,
      now,
    );
    s.orders.push(order);
    return { orderId: order.id, number: order.number, token };
  });
}

/** Owner prices a request. Each change is a new version; older versions are superseded. */
export async function createQuote(
  store: Store,
  input: { orderId: string; lines: { description: string; amountCents: number }[]; notes?: string; depositBps?: number; validDays?: number; actor: string },
  now = new Date(),
) {
  return store.tx((s) => {
    const order = s.orders.find((o) => o.id === input.orderId);
    if (!order) throw new DomainError("Order not found", "not_found");
    if (!["requested", "quoted"].includes(order.status)) throw new DomainError("Quotes can only be sent before the order is accepted.");
    if (!input.lines.length || input.lines.some((l) => !Number.isSafeInteger(l.amountCents) || l.amountCents <= 0 || !l.description.trim()))
      throw new DomainError("Each quote line needs a description and a positive amount.");
    const product = s.products.find((p) => serviceOf(s, p.category) === order.kind);
    const depositBps = input.depositBps ?? product?.depositBps ?? s.settings.defaultDepositBps;
    const totals = computeTotals({
      lines: input.lines.map((l, i) => ({ productId: `quote-line-${i}`, variantId: null, name: l.description, unitPriceCents: l.amountCents, quantity: 1, lineTotalCents: l.amountCents })),
      deliveryCents: 0,
      taxBps: s.settings.taxBps,
      depositBps,
    });
    order.quotes.forEach((q) => (q.superseded = true));
    const quote: Quote = {
      id: newId("quo"),
      version: order.quotes.length + 1,
      lines: input.lines,
      totals,
      depositBps,
      expiresAt: new Date(now.getTime() + (input.validDays ?? s.settings.quoteValidityDays) * 86_400_000).toISOString(),
      notes: input.notes ?? "",
      createdAt: now.toISOString(),
      acceptedAt: null,
      superseded: false,
    };
    order.quotes.push(quote);
    order.status = "quoted";
    order.updatedAt = now.toISOString();
    order.history.push({ at: now.toISOString(), actor: input.actor, event: `Quote v${quote.version} sent` });
    audit(s, input.actor, "quote.create", order.id, { version: quote.version, totalCents: totals.totalCents });
    return quote;
  });
}

export async function acceptQuote(store: Store, input: { orderId: string; quoteId: string }, now = new Date()) {
  return store.tx((s) => {
    const order = s.orders.find((o) => o.id === input.orderId);
    if (!order) throw new DomainError("Order not found", "not_found");
    const quote = order.quotes.find((q) => q.id === input.quoteId);
    if (!quote || quote.superseded) throw new DomainError("This quote has been replaced. Please review the latest version.");
    if (quote.acceptedAt) throw new DomainError("This quote was already accepted.");
    if (new Date(quote.expiresAt) <= now) throw new DomainError("This quote has expired. Contact us for an updated quote.", "expired");
    if (order.status !== "quoted") throw new DomainError("This quote can no longer be accepted.");
    const product = s.products.find((p) => serviceOf(s, p.category) === order.kind);
    reserveCapacity(s, { orderId: order.id, date: order.requestedDate, units: product?.capacityUnits ?? 1, holdMinutes: null, now });
    quote.acceptedAt = now.toISOString();
    order.totals = quote.totals; // snapshot on acceptance
    order.status = "awaiting_deposit";
    order.depositDueAt = new Date(now.getTime() + s.settings.depositDueDaysAfterAcceptance * 86_400_000).toISOString();
    order.balanceDueDate = addDays(order.requestedDate, -s.settings.balanceDueDaysBefore);
    order.history.push({ at: now.toISOString(), actor: "customer", event: `Quote v${quote.version} accepted` });
    order.updatedAt = now.toISOString();
    scheduleOrderReminders(s, order, now);
    return order.id;
  });
}

export async function transitionOrder(store: Store, input: { orderId: string; to: OrderStatus; actor: string; override?: boolean }, now = new Date()) {
  return store.tx((s) => {
    const order = s.orders.find((o) => o.id === input.orderId);
    if (!order) throw new DomainError("Order not found", "not_found");
    if (!canTransition(order.status, input.to) && !input.override)
      throw new DomainError(`Cannot move from ${order.status} to ${input.to}.`, "transition");
    const from = order.status;
    order.status = input.to;
    order.updatedAt = now.toISOString();
    order.history.push({ at: now.toISOString(), actor: input.actor, event: `Status ${from} → ${input.to}${input.override ? " (override)" : ""}` });
    if (input.to === "cancelled") {
      releaseCapacity(s, order.id);
      suppressOrderReminders(s, order.id);
    }
    audit(s, input.actor, "order.transition", order.id, { from, to: input.to, override: !!input.override });
    return order;
  });
}

export function findOrderByTokenHash(s: Readonly<DbState>, hash: string) {
  return s.orders.find((o) => o.trackingTokenHash === hash);
}

export function refreshPaymentStatus(s: DbState, order: Order) {
  const payments = s.payments.filter((p) => p.orderId === order.id);
  const refunds = s.refunds.filter((r) => r.orderId === order.id);
  // An open card dispute stays visible until Stripe closes it (applyStripeDispute).
  order.paymentStatus = derivePaymentStatus(order.totals?.totalCents ?? 0, payments, refunds, order.paymentStatus === "disputed");
}

export const todayLocal = () => localDate();
