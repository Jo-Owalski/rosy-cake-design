/**
 * DbState (lib/db/types.ts) ↔ Postgres rows (supabase/migrations). Pure functions, no I/O, so the
 * mapping is tested without a database (tests/supabase-mapping.test.ts round-trips the demo state).
 * Column names are snake_case; nested arrays become child tables; French overlays stay jsonb.
 */
import type { DbState, Order, Product, WhatsappTemplateRecord } from "@/lib/db/types";

export type Row = Record<string, unknown>;
export const TABLES = [
  "business_settings", "app_counters", "encrypted_credentials", "audit_events", "categories", "products", "variants", "product_media",
  "contacts", "contact_tags", "consent_events", "suppressions", "promotions", "promotion_redemptions", "orders", "order_items",
  "order_media", "order_history", "quotes", "reservations", "payments", "refunds", "invoices", "reminder_jobs", "webhook_events",
  "conversations", "messages", "campaigns", "campaign_recipients", "carts", "cart_lines", "whatsapp_templates", "outbox_messages", "recipes", "digital_products", "digital_purchases", "push_subscriptions",
] as const;
export type TableName = (typeof TABLES)[number];
export type Tables = Record<TableName, Row[]>;

const nul = <T>(v: T | undefined | null): T | null => (v === undefined ? null : v);
const s = (v: unknown) => v as string;
const n = (v: unknown) => v as number;
const sn = (v: unknown) => (v == null ? null : (v as string));
const nn = (v: unknown) => (v == null ? null : (v as number));
/** Postgres returns timestamptz as "+00:00"; the app stores ISO "Z". */
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const isoS = (v: unknown) => new Date(v as string).toISOString();
const by = <T>(rows: Row[], key: string, value: unknown) => rows.filter((r) => r[key] === value) as T[];
const pos = (a: Row, b: Row) => n(a.position) - n(b.position);

/** Empty tables, to map one entity at a time: rowsToState({ ...emptyTables(), products: [...] }). */
export const emptyTables = (): Tables => Object.fromEntries(TABLES.map((k) => [k, [] as Row[]])) as Tables;

/** A state with nothing in it, to map one entity at a time: stateToRows({ ...emptyState(), products: [p] }). */
export const emptyState = (): DbState =>
  ({ version: 2, settings: undefined as unknown as DbState["settings"], categories: [], products: [], carts: [], conversations: [], messages: [], campaigns: [], campaignRecipients: [], credentials: [], contacts: [], consentEvents: [], suppressions: [], orders: [], reservations: [], payments: [], refunds: [], invoices: [], invoiceSeq: 0, orderSeq: 1000, reminderJobs: [], webhookEvents: [], promotions: [], redemptions: [], outbox: [], audit: [], whatsappTemplates: [] });

export function stateToRows(st: DbState): Tables {
  const t = emptyTables();
  if (st.settings) t.business_settings.push({ id: 1, data: st.settings });
  t.app_counters.push({ key: "orderSeq", value: st.orderSeq }, { key: "invoiceSeq", value: st.invoiceSeq });
  for (const c of st.credentials) t.encrypted_credentials.push({ id: `${c.provider}:${c.name}`, provider: c.provider, name: c.name, ciphertext: c.ciphertext, key_version: c.keyVersion, last4: c.last4, rotated_at: c.rotatedAt });
  for (const a of st.audit) t.audit_events.push({ id: a.id, at: a.at, actor: a.actor, action: a.action, target: a.target, meta: a.meta });
  for (const c of st.categories) t.categories.push({ id: c.id, slug: c.slug, name: c.name, description: c.description, service: c.service, position: c.position, published: c.published, fr: nul(c.fr) });
  for (const p of st.products) {
    t.products.push({
      id: p.id, slug: p.slug, name: p.name, category: p.category, summary: p.summary, description: p.description, pricing: p.pricing, flavours: p.flavours,
      allows_inscription: p.allowsInscription, lead_time_days: p.leadTimeDays, deposit_bps: p.depositBps, capacity_units: p.capacityUnits, allergen_note: p.allergenNote,
      published: p.published, featured: p.featured, placeholder_tone: p.placeholderTone, fr: nul(p.fr),
    });
    p.variants.forEach((v, i) => t.variants.push({ id: v.id, product_id: p.id, label: v.label, servings: v.servings, price_cents: v.priceCents, position: i, fr: nul(v.fr) }));
    p.images.forEach((m, i) => t.product_media.push({ id: m.id, product_id: p.id, storage_path: m.src, alt: m.alt, width: m.width, height: m.height, position: i }));
  }
  for (const c of st.contacts) {
    t.contacts.push({ id: c.id, name: c.name, phone_e164: c.phoneE164, whatsapp_e164: nul(c.whatsappE164), email: c.email, created_at: c.createdAt, preferred_locale: c.preferredLocale ?? null });
    for (const tag of c.tags) t.contact_tags.push({ contact_id: c.id, tag });
  }
  // Consent events are append-only and have no id in the app: the id is the customer, channel and
  // time, plus a counter for events recorded in the same millisecond (stable across loads).
  const sameInstant = new Map<string, number>();
  st.consentEvents.forEach((e) => {
    const base = `ce:${e.contactId}:${e.channel}:${e.at}`;
    const n = sameInstant.get(base) ?? 0;
    sameInstant.set(base, n + 1);
    t.consent_events.push({ id: `${base}:${String(n).padStart(3, "0")}`, contact_id: e.contactId, channel: e.channel, status: e.status, source: e.source, evidence: e.evidence, at: e.at });
  });
  for (const x of st.suppressions) t.suppressions.push({ contact_id: x.contactId, channel: x.channel, at: x.at });
  for (const p of st.promotions) {
    t.promotions.push({ id: p.id, name: p.name, code: p.code, kind: p.kind, value: p.value, starts_at: p.startsAt, ends_at: p.endsAt, min_spend_cents: p.minSpendCents, eligible_product_ids: p.eligibleProductIds, usage_limit: p.usageLimit, usage_count: p.usageCount, active: p.active, show_on_storefront: p.showOnStorefront });
  }
  for (const r of st.redemptions) t.promotion_redemptions.push({ promotion_id: r.promotionId, order_id: r.orderId, at: r.at });
  for (const o of st.orders) {
    t.orders.push({
      id: o.id, number: o.number, source: o.source, locale: o.locale ?? "en", kind: o.kind, contact_id: o.contactId, status: o.status, payment_status: o.paymentStatus,
      fulfillment: o.fulfillment, delivery_address: o.deliveryAddress, requested_date: o.requestedDate, description: o.description, dietary_notes: o.dietaryNotes,
      guest_count: o.guestCount, totals: o.totals, deposit_due_at: o.depositDueAt, balance_due_date: o.balanceDueDate, promotion_id: o.promotionId,
      tracking_token_hash: o.trackingTokenHash, needs_reconciliation: o.needsReconciliation, created_at: o.createdAt, updated_at: o.updatedAt,
    });
    o.items.forEach((it, i) => t.order_items.push({ id: `${o.id}:item:${i}`, order_id: o.id, product_id: it.productId, variant_id: it.variantId, name: it.name, variant_label: it.variantLabel, flavour: it.flavour, inscription: it.inscription, unit_price_cents: it.unitPriceCents, quantity: it.quantity, line_total_cents: it.lineTotalCents, position: i }));
    for (const m of o.media) t.order_media.push({ id: m.id, order_id: o.id, storage_path: m.storageKey, content_type: m.contentType, bytes: m.bytes, source: m.source });
    o.history.forEach((h, i) => t.order_history.push({ order_id: o.id, seq: i, at: h.at, actor: h.actor, event: h.event }));
    for (const q of o.quotes) t.quotes.push({ id: q.id, order_id: o.id, version: q.version, lines: q.lines, totals: q.totals, deposit_bps: q.depositBps, expires_at: q.expiresAt, notes: q.notes, created_at: q.createdAt, accepted_at: q.acceptedAt, superseded: q.superseded });
  }
  for (const r of st.reservations) t.reservations.push({ id: r.id, order_id: r.orderId, local_date: r.date, units: r.units, expires_at: r.expiresAt, released: r.released });
  for (const p of st.payments) t.payments.push({ id: p.id, order_id: p.orderId, amount_cents: p.amountCents, method: p.method, state: p.state, external_id: p.externalId, reference: p.reference, verified_at: p.verifiedAt, created_at: p.createdAt });
  for (const r of st.refunds) t.refunds.push({ id: r.id, order_id: r.orderId, payment_id: r.paymentId, amount_cents: r.amountCents, reason: r.reason, external_id: r.externalId ?? null, created_at: r.createdAt });
  for (const v of st.invoices) t.invoices.push({ id: v.id, number: v.number, order_id: v.orderId, kind: v.kind, payment_id: v.paymentId, quote_id: v.quoteId, snapshot: v.snapshot, issued_at: v.issuedAt });
  for (const j of st.reminderJobs) t.reminder_jobs.push({ id: j.id, key: j.key, order_id: j.orderId, kind: j.kind, channel: j.channel, due_date: j.dueDate, send_on: j.sendOn, status: j.status, attempts: j.attempts, lease_until: j.leaseUntil, last_error: j.lastError });
  for (const w of st.webhookEvents) t.webhook_events.push({ key: w.key, received_at: w.receivedAt });
  for (const c of st.conversations) t.conversations.push({ id: c.id, contact_id: c.contactId, provider: c.provider, mode: c.mode, takeover_reason: c.takeoverReason, last_inbound_at: c.lastInboundAt, updated_at: c.updatedAt });
  for (const m of st.messages) t.messages.push({ id: m.id, conversation_id: m.conversationId, direction: m.direction, origin: m.origin, provider_message_id: m.providerMessageId, status: m.status, body: m.body, media_keys: m.mediaKeys, created_at: m.createdAt });
  for (const c of st.campaigns) t.campaigns.push({ id: c.id, name: c.name, channel: c.channel, subject: c.subject, body: c.body, template_name: c.templateName, ...(c.templateParams?.length ? { template_params: c.templateParams } : {}), segment_tags: c.segment.tags, fr: nul(c.fr), status: c.status, created_at: c.createdAt, queued_at: c.queuedAt });
  for (const r of st.campaignRecipients) t.campaign_recipients.push({ campaign_id: r.campaignId, contact_id: r.contactId, status: r.status, provider_message_id: r.providerMessageId, error: r.error });
  for (const c of st.carts) {
    t.carts.push({ id: c.id, updated_at: c.updatedAt });
    c.lines.forEach((l, i) => t.cart_lines.push({ id: l.id, cart_id: c.id, product_id: l.productId, variant_id: l.variantId, quantity: l.quantity, flavour: l.flavour, inscription: l.inscription, position: i }));
  }
  for (const r of st.recipes ?? [])
    t.recipes.push({ id: r.id, locale: r.locale, slug: r.slug, title: r.title, summary: r.summary, cover_path: r.coverPath, cover_alt: r.coverAlt, prep_minutes: r.prepMinutes, cook_minutes: r.cookMinutes, servings: r.servings, ingredients: r.ingredients, steps: r.steps, tips: r.tips, tags: r.tags, video_url: r.videoUrl, translation_of: r.translationOf, status: r.status, published_at: r.publishedAt, created_at: r.createdAt, updated_at: r.updatedAt });
  for (const d of st.digitalProducts ?? [])
    t.digital_products.push({ id: d.id, slug: d.slug, title: d.title, description: d.description, cover_path: d.coverPath, price_cents: d.priceCents, file_path_en: d.filePathEn, file_path_fr: d.filePathFr, published: d.published, fr: nul(d.fr), created_at: d.createdAt, updated_at: d.updatedAt });
  for (const p of st.digitalPurchases ?? [])
    t.digital_purchases.push({ id: p.id, product_id: p.productId, locale: p.locale, email: p.email, name: p.name, amount_cents: p.amountCents, tax_cents: p.taxCents, status: p.status, stripe_session_id: p.stripeSessionId, stripe_payment_intent_id: p.stripePaymentIntentId, paid_at: p.paidAt, download_token_hash: p.downloadTokenHash, download_expires_at: p.downloadExpiresAt, download_count: p.downloadCount, max_downloads: p.maxDownloads, created_at: p.createdAt });
  for (const p of st.pushSubscriptions ?? [])
    t.push_subscriptions.push({ id: p.id, admin_id: p.adminId, endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth, user_agent: p.userAgent, created_at: p.createdAt, last_success_at: p.lastSuccessAt, failures: p.failures });
  for (const w of st.whatsappTemplates ?? [])
    for (const locale of ["en", "fr"] as const) {
      const l = w.languages[locale];
      t.whatsapp_templates.push({ key: w.key, locale, ...(w.label ? { label: w.label } : {}), name: w.name, category: w.category, body: l.body, examples: l.examples, status: l.status, rejected_reason: l.rejectedReason, meta_template_id: l.metaTemplateId, submitted_at: l.submittedAt, last_checked_at: l.lastCheckedAt });
    }
  for (const m of st.outbox) t.outbox_messages.push({ id: m.id, channel: m.channel, to_address: m.to, subject: m.subject, body: m.body, purpose: m.purpose, provider: m.provider, provider_message_id: m.providerMessageId, status: m.status, created_at: m.createdAt });
  return t;
}

export function rowsToState(t: Tables): DbState {
  const counters = Object.fromEntries(t.app_counters.map((r) => [s(r.key), n(r.value)]));
  const products: Product[] = t.products.map((p) => ({
    id: s(p.id), slug: s(p.slug), name: s(p.name), category: s(p.category), summary: s(p.summary), description: s(p.description), pricing: p.pricing as Product["pricing"],
    variants: by<Row>(t.variants, "product_id", p.id).sort(pos).map((v) => ({ id: s(v.id), label: s(v.label), servings: s(v.servings), priceCents: n(v.price_cents), ...(v.fr ? { fr: v.fr as Product["variants"][number]["fr"] } : {}) })),
    flavours: (p.flavours as string[]) ?? [], allowsInscription: Boolean(p.allows_inscription), leadTimeDays: nn(p.lead_time_days), depositBps: nn(p.deposit_bps),
    capacityUnits: n(p.capacity_units), published: Boolean(p.published), featured: Boolean(p.featured), placeholderTone: p.placeholder_tone as Product["placeholderTone"],
    images: by<Row>(t.product_media, "product_id", p.id).sort(pos).map((m) => ({ id: s(m.id), src: s(m.storage_path), alt: s(m.alt), width: n(m.width), height: n(m.height) })),
    allergenNote: s(p.allergen_note), ...(p.fr ? { fr: p.fr as Product["fr"] } : {}),
  }));
  const orders: Order[] = t.orders.map((o) => ({
    id: s(o.id), number: s(o.number), source: o.source as Order["source"], locale: o.locale as Order["locale"], kind: o.kind as Order["kind"], contactId: s(o.contact_id),
    status: o.status as Order["status"], paymentStatus: o.payment_status as Order["paymentStatus"], fulfillment: o.fulfillment as Order["fulfillment"], deliveryAddress: sn(o.delivery_address),
    requestedDate: s(o.requested_date), description: s(o.description), dietaryNotes: s(o.dietary_notes), guestCount: nn(o.guest_count),
    items: by<Row>(t.order_items, "order_id", o.id).sort(pos).map((it) => ({ productId: s(it.product_id), variantId: sn(it.variant_id), name: s(it.name), variantLabel: sn(it.variant_label), flavour: sn(it.flavour), inscription: sn(it.inscription), unitPriceCents: n(it.unit_price_cents), quantity: n(it.quantity), lineTotalCents: n(it.line_total_cents) })),
    media: by<Row>(t.order_media, "order_id", o.id).map((m) => ({ id: s(m.id), storageKey: s(m.storage_path), contentType: s(m.content_type), bytes: n(m.bytes), source: m.source as Order["media"][number]["source"] })),
    quotes: by<Row>(t.quotes, "order_id", o.id).sort((a, b) => n(a.version) - n(b.version)).map((q) => ({ id: s(q.id), version: n(q.version), lines: q.lines as Order["quotes"][number]["lines"], totals: q.totals as Order["quotes"][number]["totals"], depositBps: n(q.deposit_bps), expiresAt: isoS(q.expires_at), notes: s(q.notes), createdAt: isoS(q.created_at), acceptedAt: iso(q.accepted_at), superseded: Boolean(q.superseded) })),
    totals: (o.totals as Order["totals"]) ?? null, depositDueAt: iso(o.deposit_due_at), balanceDueDate: sn(o.balance_due_date), promotionId: sn(o.promotion_id),
    trackingTokenHash: s(o.tracking_token_hash), needsReconciliation: Boolean(o.needs_reconciliation), createdAt: isoS(o.created_at), updatedAt: isoS(o.updated_at),
    history: by<Row>(t.order_history, "order_id", o.id).sort((a, b) => n(a.seq) - n(b.seq)).map((h) => ({ at: isoS(h.at), actor: s(h.actor), event: s(h.event) })),
  }));
  const templates = new Map<string, WhatsappTemplateRecord>();
  for (const r of t.whatsapp_templates) {
    const key = s(r.key) as WhatsappTemplateRecord["key"];
    const rec = templates.get(key) ?? ({ key, ...(r.label ? { label: s(r.label) } : {}), name: s(r.name), category: r.category as WhatsappTemplateRecord["category"], languages: {} } as WhatsappTemplateRecord);
    rec.languages[r.locale as "en" | "fr"] = { body: s(r.body), examples: (r.examples as string[]) ?? [], status: r.status as WhatsappTemplateRecord["languages"]["en"]["status"], rejectedReason: sn(r.rejected_reason), metaTemplateId: sn(r.meta_template_id), submittedAt: iso(r.submitted_at), lastCheckedAt: iso(r.last_checked_at) };
    templates.set(key, rec);
  }
  return {
    version: 2,
    settings: t.business_settings[0]?.data as DbState["settings"],
    categories: t.categories.sort(pos).map((c) => ({ id: s(c.id), slug: s(c.slug), name: s(c.name), description: s(c.description), service: c.service as DbState["categories"][number]["service"], position: n(c.position), published: Boolean(c.published), ...(c.fr ? { fr: c.fr as DbState["categories"][number]["fr"] } : {}) })),
    products,
    carts: t.carts.map((c) => ({ id: s(c.id), updatedAt: isoS(c.updated_at), lines: by<Row>(t.cart_lines, "cart_id", c.id).sort(pos).map((l) => ({ id: s(l.id), productId: s(l.product_id), variantId: s(l.variant_id), quantity: n(l.quantity), flavour: sn(l.flavour), inscription: sn(l.inscription) })) })),
    conversations: t.conversations.map((c) => ({ id: s(c.id), contactId: s(c.contact_id), provider: c.provider as "meta" | "mock", mode: c.mode as "auto" | "human", takeoverReason: sn(c.takeover_reason), lastInboundAt: iso(c.last_inbound_at), updatedAt: isoS(c.updated_at) })),
    messages: t.messages.sort((a, b) => s(a.created_at).localeCompare(s(b.created_at))).map((m) => ({ id: s(m.id), conversationId: s(m.conversation_id), direction: m.direction as "in" | "out", origin: m.origin as DbState["messages"][number]["origin"], providerMessageId: sn(m.provider_message_id), status: m.status as DbState["messages"][number]["status"], body: s(m.body ?? ""), mediaKeys: (m.media_keys as string[]) ?? [], createdAt: isoS(m.created_at) })),
    campaigns: t.campaigns.map((c) => ({ id: s(c.id), name: s(c.name), channel: c.channel as "email" | "whatsapp", subject: s(c.subject), body: s(c.body), templateName: sn(c.template_name), ...((c.template_params as string[] | null)?.length ? { templateParams: c.template_params as string[] } : {}), segment: { tags: (c.segment_tags as string[]) ?? [] }, ...(c.fr ? { fr: c.fr as DbState["campaigns"][number]["fr"] } : {}), status: c.status as DbState["campaigns"][number]["status"], createdAt: isoS(c.created_at), queuedAt: iso(c.queued_at) })),
    campaignRecipients: t.campaign_recipients.map((r) => ({ campaignId: s(r.campaign_id), contactId: s(r.contact_id), status: r.status as DbState["campaignRecipients"][number]["status"], providerMessageId: sn(r.provider_message_id), error: sn(r.error) })),
    credentials: t.encrypted_credentials.map((c) => ({ provider: c.provider as DbState["credentials"][number]["provider"], name: s(c.name), ciphertext: s(c.ciphertext), keyVersion: n(c.key_version), last4: s(c.last4), rotatedAt: isoS(c.rotated_at) })),
    contacts: t.contacts.map((c) => ({ id: s(c.id), name: s(c.name), phoneE164: sn(c.phone_e164), whatsappE164: sn(c.whatsapp_e164), email: sn(c.email), tags: by<Row>(t.contact_tags, "contact_id", c.id).map((x) => s(x.tag)), createdAt: isoS(c.created_at), preferredLocale: (c.preferred_locale ?? undefined) as "en" | "fr" | undefined })),
    consentEvents: t.consent_events.sort((a, b) => isoS(a.at).localeCompare(isoS(b.at)) || s(a.id).localeCompare(s(b.id))).map((e) => ({ contactId: s(e.contact_id), channel: e.channel as "email" | "whatsapp", status: e.status as "granted" | "revoked", source: s(e.source), evidence: s(e.evidence), at: isoS(e.at) })),
    suppressions: t.suppressions.map((x) => ({ contactId: s(x.contact_id), channel: x.channel as "email" | "whatsapp", at: isoS(x.at) })),
    orders,
    reservations: t.reservations.map((r) => ({ id: s(r.id), orderId: s(r.order_id), date: s(r.local_date), units: n(r.units), expiresAt: iso(r.expires_at), released: Boolean(r.released) })),
    payments: t.payments.map((p) => ({ id: s(p.id), orderId: s(p.order_id), amountCents: n(p.amount_cents), method: p.method as DbState["payments"][number]["method"], state: p.state as DbState["payments"][number]["state"], externalId: sn(p.external_id), reference: sn(p.reference), verifiedAt: iso(p.verified_at), createdAt: isoS(p.created_at) })),
    refunds: t.refunds.map((r) => ({ id: s(r.id), orderId: s(r.order_id), paymentId: s(r.payment_id), amountCents: n(r.amount_cents), reason: s(r.reason), ...(r.external_id ? { externalId: s(r.external_id) } : {}), createdAt: isoS(r.created_at) })),
    invoices: t.invoices.map((v) => ({ id: s(v.id), number: s(v.number), orderId: s(v.order_id), kind: v.kind as DbState["invoices"][number]["kind"], paymentId: sn(v.payment_id), quoteId: sn(v.quote_id), snapshot: v.snapshot as DbState["invoices"][number]["snapshot"], issuedAt: isoS(v.issued_at) })),
    invoiceSeq: counters.invoiceSeq ?? 0,
    orderSeq: counters.orderSeq ?? 1000,
    reminderJobs: t.reminder_jobs.map((j) => ({ id: s(j.id), key: s(j.key), orderId: s(j.order_id), kind: j.kind as "deposit" | "balance", channel: j.channel as "email" | "whatsapp", dueDate: s(j.due_date), sendOn: s(j.send_on), status: j.status as DbState["reminderJobs"][number]["status"], attempts: n(j.attempts), leaseUntil: iso(j.lease_until), lastError: sn(j.last_error) })),
    webhookEvents: t.webhook_events.map((w) => ({ key: s(w.key), receivedAt: isoS(w.received_at) })),
    promotions: t.promotions.map((p) => ({ id: s(p.id), name: s(p.name), code: sn(p.code), kind: p.kind as "fixed" | "percent", value: n(p.value), startsAt: iso(p.starts_at), endsAt: iso(p.ends_at), minSpendCents: n(p.min_spend_cents), eligibleProductIds: (p.eligible_product_ids as string[]) ?? [], usageLimit: nn(p.usage_limit), usageCount: n(p.usage_count), active: Boolean(p.active), showOnStorefront: Boolean(p.show_on_storefront) })),
    redemptions: t.promotion_redemptions.map((r) => ({ promotionId: s(r.promotion_id), orderId: s(r.order_id), at: isoS(r.at) })),
    outbox: t.outbox_messages.sort((a, b) => s(a.created_at).localeCompare(s(b.created_at))).map((m) => ({ id: s(m.id), channel: m.channel as "email" | "whatsapp", to: s(m.to_address), subject: sn(m.subject), body: s(m.body), purpose: m.purpose as "transactional" | "marketing", provider: m.provider as "mock" | "resend" | "meta", providerMessageId: sn(m.provider_message_id), status: m.status as "sent" | "failed", createdAt: isoS(m.created_at) })),
    audit: t.audit_events.sort((a, b) => s(a.at).localeCompare(s(b.at))).map((a) => ({ id: s(a.id), at: isoS(a.at), actor: s(a.actor), action: s(a.action), target: s(a.target), meta: (a.meta as DbState["audit"][number]["meta"]) ?? {} })),
    whatsappTemplates: [...templates.values()],
    recipes: t.recipes.map((r) => ({ id: s(r.id), locale: r.locale as "en" | "fr", slug: s(r.slug), title: s(r.title), summary: s(r.summary ?? ""), coverPath: sn(r.cover_path), coverAlt: s(r.cover_alt ?? ""), prepMinutes: r.prep_minutes == null ? null : n(r.prep_minutes), cookMinutes: r.cook_minutes == null ? null : n(r.cook_minutes), servings: s(r.servings ?? ""), ingredients: (r.ingredients as string[]) ?? [], steps: (r.steps as string[]) ?? [], tips: s(r.tips ?? ""), tags: (r.tags as string[]) ?? [], videoUrl: sn(r.video_url), translationOf: sn(r.translation_of), status: r.status as "draft" | "published", publishedAt: iso(r.published_at), createdAt: isoS(r.created_at), updatedAt: isoS(r.updated_at) })),
    digitalProducts: t.digital_products.map((d) => ({ id: s(d.id), slug: s(d.slug), title: s(d.title), description: s(d.description ?? ""), coverPath: sn(d.cover_path), priceCents: n(d.price_cents), filePathEn: sn(d.file_path_en), filePathFr: sn(d.file_path_fr), published: Boolean(d.published), ...(d.fr ? { fr: d.fr as { title?: string; description?: string } } : {}), createdAt: isoS(d.created_at), updatedAt: isoS(d.updated_at) })),
    digitalPurchases: t.digital_purchases.map((p) => ({ id: s(p.id), productId: s(p.product_id), locale: p.locale as "en" | "fr", email: s(p.email), name: s(p.name ?? ""), amountCents: n(p.amount_cents), taxCents: n(p.tax_cents ?? 0), status: p.status as DbState["digitalPurchases"] extends (infer A)[] | undefined ? A extends { status: infer S } ? S : never : never, stripeSessionId: sn(p.stripe_session_id), stripePaymentIntentId: sn(p.stripe_payment_intent_id), paidAt: iso(p.paid_at), downloadTokenHash: sn(p.download_token_hash), downloadExpiresAt: iso(p.download_expires_at), downloadCount: n(p.download_count ?? 0), maxDownloads: n(p.max_downloads ?? 5), createdAt: isoS(p.created_at) })),
    pushSubscriptions: t.push_subscriptions.map((p) => ({ id: s(p.id), adminId: s(p.admin_id), endpoint: s(p.endpoint), p256dh: s(p.p256dh), auth: s(p.auth), userAgent: s(p.user_agent ?? ""), createdAt: isoS(p.created_at), lastSuccessAt: iso(p.last_success_at), failures: n(p.failures ?? 0) })),
  };
}
