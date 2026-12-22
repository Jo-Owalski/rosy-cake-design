import type { Cents } from "@/lib/domain/money";
import type { OrderStatus, PaymentStatus } from "@/lib/domain/orders";
import type { PaymentRecord, RefundRecord } from "@/lib/domain/payments";
import type { Promotion } from "@/lib/domain/promotions";
import type { ConsentEvent, Channel } from "@/lib/domain/consent";
import type { Totals } from "@/lib/domain/pricing";
import type { Locale } from "@/lib/i18n/config";

export type NotificationEvent = "orderReceived" | "quoteSent" | "paymentReceived" | "orderReady" | "paymentReminder" | "ownerNewRequest";

export interface BrandSettings {
  name: string;
  tagline: string;
  colors: { rose: string; roseDeep: string; shell: string; ink: string; bone: string; sage: string; chocolate: string; brass: string };
}

/** State of the WhatsApp connection made through Meta Embedded Signup (coexistence or Cloud API only). */
export interface WhatsAppConnection {
  connectedAt: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  /** True when the number stays in the WhatsApp Business app (coexistence). */
  coexistence: boolean;
  /** Contact and history sync requests (coexistence only; once each, within 24 h of connecting). */
  contactSync: SyncRequest | null;
  historySync: SyncRequest | null;
  /** Progress reported by the "history" webhooks. */
  history: { progress: number; phase: number; imported: number; declined: boolean; updatedAt: string } | null;
  contactsImported: number;
}
export interface SyncRequest {
  requestedAt: string;
  requestId: string | null;
  error: string | null;
}

export interface BusinessSettings {
  brand: BrandSettings;
  isDemoData: boolean;
  contactEmail: string;
  /** Phone number shown on the site (calls). */
  contactPhone: string;
  /** WhatsApp Business number customers can write to (E.164), shown as a wa.me link. */
  whatsappBusinessE164?: string | null;
  /** Result of the owner's "Connect WhatsApp" (Meta Embedded Signup). No secrets here: the token is an encrypted credential. */
  whatsappConnection?: WhatsAppConnection | null;
  /** Social profile links (https, on each network's own domain). Empty = hidden. */
  social?: Partial<Record<"instagram" | "tiktok" | "facebook" | "youtube", string>>;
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
  ai: { model: string; instructions: string; businessFacts: string; enabled: boolean; maxStepsPerReply: number; maxRepliesPerConversationPerDay: number };
  notifications: Record<NotificationEvent, { email: boolean; whatsapp: boolean }>;
  ownerNotifyEmail: string;
  reminderChannels: ("email" | "whatsapp")[];
  /** Approved Meta template names (utility for transactional, marketing for campaigns). */
  whatsappTemplates: { paymentReminder: string; orderUpdate: string; marketing: string };
  depositDueDaysAfterAcceptance: number;
  /** Must be confirmed by the owner's accountant before production (shown as a warning until true). */
  taxValidated: boolean;
  whatsappAutoReplyEnabled: boolean;
  googleReviewUrl: string;
  /** French versions of owner-edited storefront text. Missing fields fall back to English. */
  fr?: {
    tagline?: string;
    serviceArea?: string;
    taxLabel?: string;
    openingHours?: { day: string; hours: string }[];
    policies?: { title: string; body: string }[];
    hero?: { eyebrow: string; title: string; body: string };
  };
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  service: "standard" | "custom" | "catering";
  position: number;
  published: boolean;
  fr?: { name?: string; description?: string };
}

export interface ProductImage {
  id: string;
  /** Public URL path; real uploads are served from /media/<key>. */
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface Variant {
  id: string;
  label: string;
  servings: string;
  priceCents: Cents;
  fr?: { label?: string; servings?: string };
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  /** Category slug (see Category). custom/catering categories are quote-only services. */
  category: string;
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
  images: ProductImage[];
  allergenNote: string;
  /** French text; flavours are parallel to the English list (same order). */
  fr?: { name?: string; summary?: string; description?: string; allergenNote?: string; flavours?: string[]; /** French alt text per image id. */ imageAlts?: Record<string, string> };
}

export interface Contact {
  id: string;
  name: string;
  /** Contact number (calls, shown on documents). */
  phoneE164: string | null;
  /** WhatsApp number: every WhatsApp send goes here, never to phoneE164. Optional for older data (backfilled on load). */
  whatsappE164?: string | null;
  email: string | null;
  tags: string[];
  createdAt: string;
  /** Language for emails, PDFs, WhatsApp templates and AI replies. Default "en". */
  preferredLocale?: Locale;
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
  /** Language the order was placed in (copied from the customer). Default "en". */
  locale?: Locale;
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
  kind: "quote" | "invoice" | "receipt" | "final_invoice";
  /** For receipts: the payment being acknowledged. For quotes: the quote version. */
  paymentId: string | null;
  quoteId: string | null;
  snapshot: {
    order: Order;
    contact: Contact;
    paidCents: Cents;
    balanceCents: Cents;
    payments?: PaymentRecord[];
    refunds?: RefundRecord[];
    business: Pick<BusinessSettings, "brand" | "address" | "contactEmail" | "contactPhone" | "taxLabel"> & { interacEmail?: string; taxLabelFr?: string };
  };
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

export interface CartLine {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  flavour: string | null;
  inscription: string | null;
}

export interface Cart {
  id: string;
  lines: CartLine[];
  updatedAt: string;
}

export interface Conversation {
  id: string;
  contactId: string;
  provider: "meta" | "mock";
  mode: "auto" | "human";
  takeoverReason: string | null;
  lastInboundAt: string | null;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  direction: "in" | "out";
  origin: "customer" | "assistant" | "owner_app" | "owner_dashboard" | "system";
  providerMessageId: string | null;
  status: "received" | "queued" | "sent" | "delivered" | "read" | "failed";
  body: string;
  mediaKeys: string[];
  createdAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  channel: "email" | "whatsapp";
  subject: string;
  body: string;
  /** WhatsApp marketing requires an approved Meta *marketing* template. */
  templateName: string | null;
  /** Values for {{2}}, {{3}}… of the chosen template ({{1}} is always the customer's first name). */
  templateParams?: string[];
  segment: { tags: string[] };
  /** Optional French text for contacts whose preferred language is French (English otherwise). */
  fr?: { subject?: string; body?: string };
  status: "draft" | "queued" | "sending" | "sent";
  createdAt: string;
  queuedAt: string | null;
}

export interface CampaignRecipient {
  campaignId: string;
  contactId: string;
  status: "queued" | "sent" | "skipped_no_consent" | "failed";
  providerMessageId: string | null;
  error: string | null;
}

export interface StoredCredential {
  provider: "stripe" | "resend" | "meta" | "ai_gateway" | "webpush";
  name: string;
  ciphertext: string;
  keyVersion: number;
  last4: string;
  rotatedAt: string;
}

export interface DbState {
  version: 2;
  settings: BusinessSettings;
  categories: Category[];
  products: Product[];
  carts: Cart[];
  conversations: Conversation[];
  messages: Message[];
  campaigns: Campaign[];
  campaignRecipients: CampaignRecipient[];
  credentials: StoredCredential[];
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
  /** WhatsApp template definitions and their Meta review state. Optional for older data (filled on load). */
  whatsappTemplates?: WhatsappTemplateRecord[];
  /** Recipes & ideas: one post per language (FR and EN written separately). */
  recipes?: Recipe[];
  /** The digital recipe book and its purchases. */
  digitalProducts?: DigitalProduct[];
  digitalPurchases?: DigitalPurchase[];
  /** Owner devices subscribed to order notifications (admin app, Web Push). */
  pushSubscriptions?: PushSubscriptionRecord[];
}

export interface Recipe {
  id: string;
  locale: "en" | "fr";
  slug: string;
  title: string;
  summary: string;
  coverPath: string | null;
  coverAlt: string;
  prepMinutes: number | null;
  cookMinutes: number | null;
  servings: string;
  ingredients: string[];
  steps: string[];
  tips: string;
  tags: string[];
  videoUrl: string | null;
  /** Optional link to the same recipe written in the other language (hreflang). */
  translationOf: string | null;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DigitalProduct {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverPath: string | null;
  priceCents: Cents;
  /** Private-bucket keys; a language without a file cannot be bought. */
  filePathEn: string | null;
  filePathFr: string | null;
  published: boolean;
  fr?: { title?: string; description?: string };
  createdAt: string;
  updatedAt: string;
}

export interface DigitalPurchase {
  id: string;
  productId: string;
  locale: "en" | "fr";
  email: string;
  name: string;
  amountCents: Cents;
  taxCents: Cents;
  status: "pending" | "paid" | "refunded" | "failed";
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  paidAt: string | null;
  /** SHA-256 of the opaque download token (the token itself is never stored). */
  downloadTokenHash: string | null;
  downloadExpiresAt: string | null;
  downloadCount: number;
  maxDownloads: number;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  /** Admin who subscribed (Supabase user id or demo id). */
  adminId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
  createdAt: string;
  lastSuccessAt: string | null;
  failures: number;
}

/** The three templates the app sends on its own (fixed purpose, edit only). */
export type SystemTemplateKey = "paymentReminder" | "orderUpdate" | "marketing";
/** Plus any number of the owner's own MARKETING templates for promotions and announcements. */
export type WhatsappTemplateKey = SystemTemplateKey | `custom_${string}`;
export type WhatsappTemplateStatus = "draft" | "pending" | "approved" | "rejected" | "paused" | "not_checked";

export interface WhatsappTemplateLanguage {
  /** Body with {{1}}, {{2}}… variables, as submitted to Meta. */
  body: string;
  /** One example value per variable (Meta requires them for review). */
  examples: string[];
  status: WhatsappTemplateStatus;
  rejectedReason: string | null;
  metaTemplateId: string | null;
  submittedAt: string | null;
  lastCheckedAt: string | null;
}

export interface WhatsappTemplateRecord {
  key: WhatsappTemplateKey;
  /** Owner's title for a custom template (e.g. "Promo code"); system templates use the dictionary. */
  label?: string;
  /** Same name in every language; settings.whatsappTemplates[key] is kept equal to it. */
  name: string;
  category: "UTILITY" | "MARKETING";
  languages: Record<Locale, WhatsappTemplateLanguage>;
}
