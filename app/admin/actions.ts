"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { getStore } from "@/lib/db";
import { DomainError, audit } from "@/lib/services/common";
import { createQuote, createRequest, transitionOrder } from "@/lib/services/orders";
import { recordManualPayment, refundPayment } from "@/lib/services/payments";
import { issueInvoice } from "@/lib/services/invoices";
import { dollarsToCents } from "@/lib/domain/money";
import { ORDER_STATUSES } from "@/lib/domain/orders";
import { aiSettingsSchema } from "@/lib/providers/ai";
import { seedState } from "@/fixtures/seed";
import { env } from "@/lib/config/env";

async function run(back: string, fn: (actor: string) => Promise<unknown>, okMsg: string): Promise<never> {
  const actor = await requireAdmin(); // every mutation re-checks authorization
  try {
    await fn(actor);
  } catch (e) {
    if (e instanceof DomainError || e instanceof z.ZodError || (e instanceof Error && /amount|Enter/.test(e.message))) {
      const msg = e instanceof z.ZodError ? e.issues[0].message : e.message;
      redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`);
    }
    throw e;
  }
  revalidatePath("/admin", "layout");
  redirect(`${back}${back.includes("?") ? "&" : "?"}msg=${encodeURIComponent(okMsg)}`);
}

export async function transitionAction(orderId: string, form: FormData) {
  const to = z.enum(ORDER_STATUSES).parse(form.get("to"));
  const override = form.get("override") === "on";
  return run(`/admin/orders/${orderId}`, (actor) => transitionOrder(getStore(), { orderId, to, actor, override }), "Status updated");
}

export async function quoteAction(orderId: string, form: FormData) {
  return run(`/admin/orders/${orderId}`, async (actor) => {
    const lines = String(form.get("lines") ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [description, amount] = l.split("|").map((x) => x.trim());
        if (!description || !amount) throw new DomainError("Write each line as: description | amount");
        return { description, amountCents: dollarsToCents(amount) };
      });
    const depositPct = Number(form.get("depositPct") || 0);
    await createQuote(getStore(), {
      orderId,
      lines,
      notes: String(form.get("notes") ?? ""),
      depositBps: depositPct ? Math.round(depositPct * 100) : undefined,
      validDays: Number(form.get("validDays") || 0) || undefined,
      actor,
    });
  }, "Quote created — the customer sees it on their tracking page");
}

export async function paymentAction(orderId: string, form: FormData) {
  return run(`/admin/orders/${orderId}`, async (actor) => {
    const method = z.enum(["interac", "cash"]).parse(form.get("method"));
    await recordManualPayment(getStore(), { orderId, method, amountCents: dollarsToCents(String(form.get("amount") ?? "")), reference: String(form.get("reference") ?? ""), actor });
  }, "Payment recorded");
}

export async function refundAction(orderId: string, form: FormData) {
  return run(`/admin/orders/${orderId}`, async (actor) => {
    await refundPayment(getStore(), { paymentId: String(form.get("paymentId")), amountCents: dollarsToCents(String(form.get("amount") ?? "")), reason: String(form.get("reason") ?? ""), actor });
  }, "Refund recorded (mock — no money moved)");
}

export async function invoiceAction(orderId: string, form: FormData) {
  const kind = z.enum(["invoice", "receipt"]).parse(form.get("kind"));
  return run(`/admin/orders/${orderId}`, (actor) => issueInvoice(getStore(), { orderId, kind, actor }), `${kind === "invoice" ? "Invoice" : "Receipt"} issued`);
}

export async function manualOrderAction(form: FormData) {
  return run("/admin/orders", async () => {
    await createRequest(getStore(), {
      kind: form.get("kind") === "catering" ? "catering" : "custom",
      requestedDate: String(form.get("requestedDate")),
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? "") || undefined,
      email: String(form.get("email") ?? "") || undefined,
      description: String(form.get("description") ?? ""),
      fulfillment: "pickup",
      media: [],
      source: "manual",
    });
  }, "Order entered");
}

const productSchema = z.object({
  name: z.string().trim().min(2).max(80),
  summary: z.string().trim().max(200),
  leadTimeDays: z.coerce.number().int().min(0).max(365),
  published: z.boolean(),
  featured: z.boolean(),
});

export async function productAction(productId: string, form: FormData) {
  return run("/admin/catalogue", async (actor) => {
    const data = productSchema.parse({ ...Object.fromEntries(form), published: form.get("published") === "on", featured: form.get("featured") === "on" });
    const prices = form.getAll("variantPrice").map((v) => dollarsToCents(String(v)));
    await getStore().tx((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (!p) throw new DomainError("Product not found");
      Object.assign(p, data);
      p.variants.forEach((v, i) => prices[i] !== undefined && (v.priceCents = prices[i]));
      audit(s, actor, "product.update", p.id, { leadTimeDays: data.leadTimeDays, published: data.published });
    });
  }, "Product saved");
}

const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colours must be hex like #8E4A52");
const settingsSchema = z.object({
  name: z.string().trim().min(2).max(60),
  tagline: z.string().max(120),
  heroTitle: z.string().min(5).max(120),
  heroBody: z.string().max(400),
  contactEmail: z.string().email(),
  contactPhone: z.string().max(40),
  address: z.string().max(200),
  defaultLeadTimeDays: z.coerce.number().int().min(0).max(365),
  dailyCapacity: z.coerce.number().int().min(1).max(200),
  depositPct: z.coerce.number().min(0).max(100),
  taxPct: z.coerce.number().min(0).max(30),
  taxLabel: z.string().max(40),
  balanceDueDaysBefore: z.coerce.number().int().min(0).max(60),
  deliveryFee: z.string(),
  interacEmail: z.string().email(),
  blockedDates: z.string().max(2000),
  rose: HEX, roseDeep: HEX, shell: HEX, ink: HEX, bone: HEX, sage: HEX, chocolate: HEX, brass: HEX,
  aiProvider: z.enum(["mock", "anthropic"]),
  aiModel: z.string(),
  aiInstructions: z.string().max(4000),
});

export async function settingsAction(form: FormData) {
  return run("/admin/settings", async (actor) => {
    const d = settingsSchema.parse(Object.fromEntries(form));
    const ai = aiSettingsSchema.parse({ provider: d.aiProvider, model: d.aiModel, instructions: d.aiInstructions, enabled: form.get("aiEnabled") === "on" });
    const blocked = d.blockedDates.split(/[\s,]+/).filter(Boolean);
    if (blocked.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x))) throw new DomainError("Blocked dates must be YYYY-MM-DD");
    await getStore().tx((s) => {
      const st = s.settings;
      st.brand = { name: d.name, tagline: d.tagline, colors: { rose: d.rose, roseDeep: d.roseDeep, shell: d.shell, ink: d.ink, bone: d.bone, sage: d.sage, chocolate: d.chocolate, brass: d.brass } };
      st.hero = { ...st.hero, title: d.heroTitle, body: d.heroBody };
      Object.assign(st, {
        contactEmail: d.contactEmail,
        contactPhone: d.contactPhone,
        address: d.address,
        defaultLeadTimeDays: d.defaultLeadTimeDays,
        dailyCapacity: d.dailyCapacity,
        defaultDepositBps: Math.round(d.depositPct * 100),
        taxBps: Math.round(d.taxPct * 100),
        taxLabel: d.taxLabel,
        balanceDueDaysBefore: d.balanceDueDaysBefore,
        deliveryFeeCents: dollarsToCents(d.deliveryFee),
        deliveryEnabled: form.get("deliveryEnabled") === "on",
        interacEmail: d.interacEmail,
        blockedDates: blocked,
        ai,
        whatsappAutoReplyEnabled: form.get("whatsappAutoReplyEnabled") === "on",
      });
      audit(s, actor, "settings.update", "business_settings", {});
    });
  }, "Settings saved — live on the storefront now");
}

export async function promotionToggleAction(promotionId: string) {
  return run("/admin/promotions", async (actor) => {
    await getStore().tx((s) => {
      const p = s.promotions.find((x) => x.id === promotionId);
      if (!p) throw new DomainError("Promotion not found");
      p.active = !p.active;
      audit(s, actor, "promotion.toggle", p.id, { active: p.active });
    });
  }, "Promotion updated");
}

export async function resetDemoAction() {
  return run("/admin/settings", async (actor) => {
    if (env().APP_MODE !== "mock") throw new DomainError("Reset is only available in mock mode.");
    getStore().reset(seedState());
    await getStore().tx((s) => audit(s, actor, "demo.reset", "store", {}));
  }, "Demo data reset");
}
