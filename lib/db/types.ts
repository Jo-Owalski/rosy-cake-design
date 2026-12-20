import type { Cents } from "@/lib/domain/money";
import type { OrderStatus, PaymentStatus } from "@/lib/domain/orders";
import type { PaymentRecord, RefundRecord } from "@/lib/domain/payments";
import type { Promotion } from "@/lib/domain/promotions";
import type { ConsentEvent, Channel } from "@/lib/domain/consent";
import type { Totals } from "@/lib/domain/pricing";

export interface BrandSettings {
  name: string;
  tagline: string;
  colors: { rose: string; roseDeep: string; shell: string; ink: string; bone: string; sage: string; chocolate: string; brass: string };
}

export interface BusinessSettings {
  brand: BrandSettings;
  isDemoData: boolean;
  contactEmail: string;
  contactPhone: string;
  address: string;
  serviceArea: string;
  openingHours: { day: string; hours: string }[];
  closedWeekdays: number[];
  blockedDates: string[];
  defaultLeadTimeDays: number;
  maxDaysAhead: number;
  dailyCapacity: number;
  holdMinutes: number;
  taxBps: number;
  taxLabel: string;
  defaultDepositBps: number;
  balanceDueDaysBefore: number;
  quoteValidityDays: number;
  reminderOffsetsDays: number[];
  deliveryFeeCents: Cents;
  deliveryEnabled: boolean;
  interacEmail: string;
  policies: { title: string; body: string }[];
  hero: { eyebrow: string; title: string; body: string };
  ai: { provider: "mock" | "anthropic"; model: string; instructions: string; enabled: boolean };
  whatsappAutoReplyEnabled: boolean;
  googleReviewUrl: string;
}

export interface Variant {
  id: string;
  label: string;
  servings: string;
  priceCents: Cents;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: "cakes" | "cupcakes" | "pastries" | "custom" | "catering";
  summary: string;
  description: string;
  pricing: "fixed" | "quote";
  variants: Variant[];
  flavours: string[];
  allowsInscription: boolean;
  leadTimeDays: number | null;
  depositBps: number | null;
  capacityUnits: number;
  published: boolean;
  featured: boolean;
  placeholderTone: "rose" | "sage" | "chocolate" | "brass";
  allergenNote: string;
}

export interface Contact {
  id: string;
  name: string;
  phoneE164: string | null;
  email: string | null;
  tags: string[];
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  variantId: string | null;
  name: string;
  variantLabel: string | null;
  flavour: string | null;
  inscription: string | null;
  unitPriceCents: Cents;
  quantity: number;
  lineTotalCents: Cents;
}

export interface OrderMedia {
  id: string;
  storageKey: string;
  contentType: string;
  bytes: number;
  source: "website" | "whatsapp" | "admin";
}

export interface Quote {
  id: string;
  version: number;
  lines: { description: string; amountCents: Cents }[];
  totals: Totals;
  depositBps: number;
  expiresAt: string;
  notes: string;
  createdAt: string;
  acceptedAt: string | null;
  superseded: boolean;
}

export interface Order {
  id: string;
  number: string;
  source: "website" | "whatsapp" | "manual";
  kind: "standard" | "custom" | "catering";
  contactId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillment: "pickup" | "delivery";
  deliveryAddress: string | null;
  requestedDate: string;
  description: string;
  dietaryNotes: string;
  guestCount: number | null;
  items: OrderItem[];
  media: OrderMedia[];
  quotes: Quote[];
  /** Immutable snapshot of totals once priced (order placed or quote accepted). */
  totals: Totals | null;
  depositDueAt: string | null;
  balanceDueDate: string | null;
  promotionId: string | null;
  trackingTokenHash: string;
  needsReconciliation: boolean;
  createdAt: string;
  updatedAt: string;
  history: { at: string; actor: string; event: string }[];
}

export interface Reservation {
  id: string;
  orderId: string;
  date: string;
  units: number;
  expiresAt: string | null; // null = firm
  released: boolean;
}

export interface Invoice {
  id: string;
  number: string;
  orderId: string;
  kind: "invoice" | "receipt";
  snapshot: { order: Order; contact: Contact; paidCents: Cents; balanceCents: Cents; business: Pick<BusinessSettings, "brand" | "address" | "contactEmail" | "contactPhone" | "taxLabel"> };
  issuedAt: string;
}

export interface ReminderJob {
  id: string;
  key: string;
  orderId: string;
  kind: "deposit" | "balance";
  channel: Channel;
  dueDate: string;
  sendOn: string;
  status: "pending" | "claimed" | "sent" | "suppressed" | "failed" | "dead";
  attempts: number;
  leaseUntil: string | null;
  lastError: string | null;
}

export interface OutboxMessage {
  id: string;
  channel: Channel;
  to: string;
  subject: string | null;
  body: string;
  purpose: "transactional" | "marketing";
  provider: "mock" | "resend" | "meta";
  providerMessageId: string | null;
  status: "sent" | "failed";
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  meta: Record<string, string | number | boolean | null>;
}

export interface DbState {
  version: 1;
  settings: BusinessSettings;
  products: Product[];
  contacts: Contact[];
  consentEvents: ConsentEvent[];
  suppressions: { contactId: string; channel: Channel; at: string }[];
  orders: Order[];
  reservations: Reservation[];
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  invoices: Invoice[];
  invoiceSeq: number;
  orderSeq: number;
  reminderJobs: ReminderJob[];
  webhookEvents: { key: string; receivedAt: string }[];
  promotions: Promotion[];
  redemptions: { promotionId: string; orderId: string; at: string }[];
  outbox: OutboxMessage[];
  audit: AuditEvent[];
}
