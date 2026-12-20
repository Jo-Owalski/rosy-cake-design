"use server";

import { z } from "zod";
import { runAdmin } from "@/lib/admin/run";
import { getStore } from "@/lib/db";
import { audit, DomainError, newId } from "@/lib/services/common";
import { dollarsToCents } from "@/lib/domain/money";
import { checkUpload } from "@/lib/domain/uploads";
import { putObject } from "@/lib/storage";
import type { Variant } from "@/lib/db/types";

const back = "/admin/catalogue";
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const productSchema = z.object({
  name: z.string().trim().min(2).max(80),
  summary: z.string().trim().max(200),
  description: z.string().trim().max(3000),
  category: z.string().min(1),
  leadTimeDays: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().int().min(0).max(365).nullable()),
  depositPct: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().min(0).max(100).nullable()),
  capacityUnits: z.coerce.number().int().min(0).max(50),
  flavours: z.string().max(600),
  allergenNote: z.string().trim().max(400),
  nameFr: z.string().trim().max(80).default(""),
  summaryFr: z.string().trim().max(200).default(""),
  descriptionFr: z.string().trim().max(3000).default(""),
  allergenNoteFr: z.string().trim().max(400).default(""),
  flavoursFr: z.string().max(600).default(""),
  variantsFr: z.string().max(2000).default(""),
});

/** French text is optional: empty fields fall back to English on the French storefront. */
const opt = (v: string) => (v ? v : undefined);
function frenchProduct(d: z.infer<typeof productSchema>) {
  const fr = {
    name: opt(d.nameFr),
    summary: opt(d.summaryFr),
    description: opt(d.descriptionFr),
    allergenNote: opt(d.allergenNoteFr),
    flavours: d.flavoursFr.trim() ? d.flavoursFr.split(",").map((f) => f.trim()).slice(0, 20) : undefined,
  };
  return Object.values(fr).some((v) => v !== undefined) ? fr : undefined;
}

/** French sizes are lines "label | servings" in the same order as the English sizes. */
function applyFrenchVariants(variants: Variant[], raw: string): Variant[] {
  const rows = raw.split("\n").map((l) => l.trim());
  return variants.map((v, i) => {
    const [label, servings] = (rows[i] ?? "").split("|").map((x) => x?.trim() ?? "");
    return label || servings ? { ...v, fr: { label: opt(label ?? ""), servings: opt(servings ?? "") } } : { ...v, fr: undefined };
  });
}

/**
 * Variants are edited as lines "Label | servings | price". Prices are integer cents.
 * Removing a variant from a product never touches existing orders (orders snapshot items).
 */
function parseVariants(raw: string, existing: { id: string; label: string }[]) {
  const rows = raw.split("\n").map((l) => l.trim()).filter(Boolean);
  if (rows.length > 12) throw new DomainError("Up to 12 sizes per product.");
  return rows.map((l) => {
    const [label, servings, price] = l.split("|").map((x) => x?.trim() ?? "");
    if (!label || !price) throw new DomainError("Write each size as: label | servings | price");
    const cents = dollarsToCents(price);
    if (cents <= 0) throw new DomainError("Prices must be positive.");
    return { id: existing.find((v) => v.label === label)?.id ?? newId("var"), label, servings, priceCents: cents };
  });
}

export async function saveProductAction(productId: string | null, form: FormData) {
  return runAdmin(back, async (actor) => {
    const d = productSchema.parse(Object.fromEntries(form));
    await getStore().tx((s) => {
      const cat = s.categories.find((c) => c.slug === d.category);
      if (!cat) throw new DomainError("Choose a category.");
      const existing = productId ? s.products.find((p) => p.id === productId) : undefined;
      if (productId && !existing) throw new DomainError("Product not found");
      const pricing = cat.service === "standard" ? "fixed" : "quote";
      const variants = pricing === "fixed" ? applyFrenchVariants(parseVariants(String(form.get("variants") ?? ""), existing?.variants ?? []), d.variantsFr) : [];
      if (pricing === "fixed" && variants.length === 0) throw new DomainError("Add at least one size with a price.");
      const fields = {
        name: d.name,
        summary: d.summary,
        description: d.description,
        category: cat.slug,
        pricing,
        variants,
        flavours: d.flavours.split(",").map((f) => f.trim()).filter(Boolean).slice(0, 20),
        allowsInscription: form.get("allowsInscription") === "on",
        leadTimeDays: d.leadTimeDays,
        depositBps: d.depositPct === null ? null : Math.round(d.depositPct * 100),
        capacityUnits: d.capacityUnits,
        published: form.get("published") === "on",
        featured: form.get("featured") === "on",
        allergenNote: d.allergenNote,
        fr: frenchProduct(d),
      } as const;
      if (existing) {
        Object.assign(existing, fields);
        audit(s, actor, "product.update", existing.id, { published: fields.published });
      } else {
        let slug = slugify(d.name) || newId("p");
        while (s.products.some((p) => p.slug === slug)) slug = `${slug}-${Math.floor(Math.random() * 1000)}`;
        const p = { id: newId("prd"), slug, placeholderTone: "rose" as const, images: [], ...fields, variants: [...fields.variants], flavours: [...fields.flavours] };
        s.products.push(p);
        audit(s, actor, "product.create", p.id, {});
      }
    });
  }, "Product saved");
}

export async function uploadProductImageAction(productId: string, form: FormData) {
  return runAdmin(back, async (actor) => {
    const file = form.get("image");
    if (!(file instanceof File) || file.size === 0) throw new DomainError("Choose a photo.");
    const data = new Uint8Array(await file.arrayBuffer());
    const check = checkUpload({ size: file.size, type: file.type }, data.subarray(0, 16));
    if (!check.ok) throw new DomainError(check.reason);
    const alt = String(form.get("alt") ?? "").trim().slice(0, 160);
    if (!alt) throw new DomainError("Describe the photo (alt text) for accessibility.");
    const key = newId("img");
    await putObject("catalogue", key, data, check.type);
    await getStore().tx((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (!p) throw new DomainError("Product not found");
      if (p.images.length >= 8) throw new DomainError("Up to 8 photos per product.");
      p.images.push({ id: key, src: `/media/${key}`, alt, width: 1200, height: 1500 });
      audit(s, actor, "product.image.add", p.id, {});
    });
  }, "Photo added");
}

export async function removeProductImageAction(productId: string, imageId: string) {
  return runAdmin(back, async (actor) => {
    await getStore().tx((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (!p) throw new DomainError("Product not found");
      p.images = p.images.filter((i) => i.id !== imageId); // file kept in storage: issued material may reference it
      audit(s, actor, "product.image.remove", p.id, {});
    });
  }, "Photo removed from the product");
}

const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300),
  service: z.enum(["standard", "custom", "catering"]),
  position: z.coerce.number().int().min(0).max(99),
  nameFr: z.string().trim().max(60).default(""),
  descriptionFr: z.string().trim().max(300).default(""),
});

export async function saveCategoryAction(categoryId: string | null, form: FormData) {
  return runAdmin(back, async (actor) => {
    const { nameFr, descriptionFr, ...d } = categorySchema.parse(Object.fromEntries(form));
    const fr = nameFr || descriptionFr ? { name: opt(nameFr), description: opt(descriptionFr) } : undefined;
    await getStore().tx((s) => {
      const existing = categoryId ? s.categories.find((c) => c.id === categoryId) : undefined;
      if (categoryId && !existing) throw new DomainError("Category not found");
      if (existing) {
        if (existing.service !== d.service && s.products.some((p) => p.category === existing.slug))
          throw new DomainError("Move this category's products before changing how it is sold.");
        Object.assign(existing, { ...d, fr, published: form.get("published") === "on" });
        audit(s, actor, "category.update", existing.id, {});
      } else {
        const slug = slugify(d.name);
        if (!slug || s.categories.some((c) => c.slug === slug)) throw new DomainError("A category with that name already exists.");
        s.categories.push({ id: newId("cat"), slug, ...d, fr, published: form.get("published") === "on" });
        audit(s, actor, "category.create", slug, {});
      }
    });
  }, "Category saved");
}
