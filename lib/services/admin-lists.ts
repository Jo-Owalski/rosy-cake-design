import type { Campaign, Contact, DbState, Order, Product } from "@/lib/db/types";
import type { Promotion } from "@/lib/domain/promotions";
import { orderBalance } from "./payments";

/** Server-side lists for the admin data tables: filters from URL params, sort, pages of 20. */
export type ListParams = Record<string, string | undefined> & { page?: string };

export function paginate<T>(rows: T[], page: string | number | undefined, pageSize = 20) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pages);
  return { rows: rows.slice((p - 1) * pageSize, p * pageSize), total, page: p, pages, pageSize };
}

/** Accepts only known sort keys ("key" ascending, "-key" descending); anything else → fallback. */
export function pickSort<K extends string>(raw: string | undefined, keys: readonly K[], fallback: K | `-${K}`): { sort: K | `-${K}`; key: K; dir: 1 | -1 } {
  const ok = raw && keys.includes(raw.replace(/^-/, "") as K);
  const sort = (ok ? raw : fallback) as K | `-${K}`;
  return { sort, key: sort.replace(/^-/, "") as K, dir: sort.startsWith("-") ? -1 : 1 };
}

const has = (q: string, ...fields: (string | null | undefined)[]) => fields.some((f) => (f ?? "").toLowerCase().includes(q));
const digitsIn = (q: string, ...nums: (string | null | undefined)[]) => {
  const d = q.replace(/\D/g, "");
  return d.length >= 3 && nums.some((n) => (n ?? "").replace(/\D/g, "").includes(d));
};

// Orders ----------------------------------------------------------------------------------
export type OrderRow = { order: Order; contact: Contact | undefined; outstandingCents: number; conversationId: string | null };
const ORDER_SORTS = ["date", "number", "total", "created"] as const;

export function listOrders(s: Readonly<DbState>, p: ListParams = {}) {
  const q = (p.q ?? "").toLowerCase().trim();
  let rows: OrderRow[] = s.orders.map((o) => ({
    order: o,
    contact: s.contacts.find((c) => c.id === o.contactId),
    outstandingCents: o.totals ? orderBalance(s, o.id).outstandingCents : 0,
    conversationId: s.conversations.find((c) => c.contactId === o.contactId)?.id ?? null,
  }));
  rows = rows.filter(({ order: o, contact: c }) => {
    if (q && !has(q, o.number, c?.name, c?.email, o.description) && !digitsIn(q, c?.phoneE164, c?.whatsappE164)) return false;
    if (p.status && o.status !== p.status) return false;
    if (p.payment && o.paymentStatus !== p.payment) return false;
    if ((p.fulfillment === "pickup" || p.fulfillment === "delivery") && o.fulfillment !== p.fulfillment) return false;
    if ((p.lang === "en" || p.lang === "fr") && (o.locale ?? "en") !== p.lang) return false;
    if (p.from && /^\d{4}-\d{2}-\d{2}$/.test(p.from) && o.requestedDate < p.from) return false;
    if (p.to && /^\d{4}-\d{2}-\d{2}$/.test(p.to) && o.requestedDate > p.to) return false;
    if (p.contact && o.contactId !== p.contact) return false;
    return true;
  });
  const { sort, key, dir } = pickSort(p.sort, ORDER_SORTS, "date");
  rows.sort((a, b) => {
    const v = key === "number" ? a.order.number.localeCompare(b.order.number) : key === "total" ? (a.order.totals?.totalCents ?? 0) - (b.order.totals?.totalCents ?? 0) : key === "created" ? a.order.createdAt.localeCompare(b.order.createdAt) : a.order.requestedDate.localeCompare(b.order.requestedDate);
    return v * dir || a.order.id.localeCompare(b.order.id);
  });
  return { ...paginate(rows, p.page), sort };
}

// Catalogue --------------------------------------------------------------------------------
const PRODUCT_SORTS = ["name", "price", "category"] as const;
export const minPrice = (pr: Product) => (pr.variants.length ? Math.min(...pr.variants.map((v) => v.priceCents)) : 0);

export function listProducts(s: Pick<Readonly<DbState>, "products">, p: ListParams = {}) {
  const q = (p.q ?? "").toLowerCase().trim();
  let rows = s.products.filter((pr) => {
    if (q && !has(q, pr.name, pr.fr?.name, pr.summary, pr.slug)) return false;
    if (p.category && pr.category !== p.category) return false;
    if (p.published === "yes" && !pr.published) return false;
    if (p.published === "no" && pr.published) return false;
    if ((p.pricing === "fixed" || p.pricing === "quote") && pr.pricing !== p.pricing) return false;
    return true;
  });
  const { sort, key, dir } = pickSort(p.sort, PRODUCT_SORTS, "name");
  rows = [...rows].sort((a, b) => {
    const v = key === "price" ? minPrice(a) - minPrice(b) : key === "category" ? a.category.localeCompare(b.category) : a.name.localeCompare(b.name, "fr");
    return v * dir || a.id.localeCompare(b.id);
  });
  return { ...paginate(rows, p.page), sort };
}

// Campaigns --------------------------------------------------------------------------------
const CAMPAIGN_SORTS = ["name", "created"] as const;

export function listCampaigns(s: Readonly<DbState>, p: ListParams = {}) {
  const q = (p.q ?? "").toLowerCase().trim();
  let rows: Campaign[] = s.campaigns.filter((c) => {
    if (q && !has(q, c.name, c.subject, c.templateName)) return false;
    if ((p.channel === "email" || p.channel === "whatsapp") && c.channel !== p.channel) return false;
    if (p.status && c.status !== p.status) return false;
    return true;
  });
  const { sort, key, dir } = pickSort(p.sort, CAMPAIGN_SORTS, "-created");
  rows = [...rows].sort((a, b) => (key === "name" ? a.name.localeCompare(b.name, "fr") : a.createdAt.localeCompare(b.createdAt)) * dir || a.id.localeCompare(b.id));
  return { ...paginate(rows, p.page), sort };
}

// Promotions -------------------------------------------------------------------------------
const PROMO_SORTS = ["name", "used", "ends"] as const;

export function listPromotions(s: Readonly<DbState>, p: ListParams = {}) {
  const q = (p.q ?? "").toLowerCase().trim();
  let rows: Promotion[] = s.promotions.filter((pr) => {
    if (q && !has(q, pr.name, pr.code)) return false;
    if (p.state === "active" && !pr.active) return false;
    if (p.state === "paused" && pr.active) return false;
    if ((p.kind === "percent" || p.kind === "fixed") && pr.kind !== p.kind) return false;
    return true;
  });
  const { sort, key, dir } = pickSort(p.sort, PROMO_SORTS, "name");
  rows = [...rows].sort((a, b) => {
    const v = key === "used" ? a.usageCount - b.usageCount : key === "ends" ? (a.endsAt ?? "9999").localeCompare(b.endsAt ?? "9999") : a.name.localeCompare(b.name, "fr");
    return v * dir || a.id.localeCompare(b.id);
  });
  return { ...paginate(rows, p.page), sort };
}
