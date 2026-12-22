"use server";

import { z } from "zod";
import { runAdmin } from "@/lib/admin/run";
import { getRepos } from "@/lib/db/repos";
import { CATALOGUE_TAG } from "@/lib/db/repos/public-catalogue";
import { DomainError, newId } from "@/lib/services/common";
import { addProductImage, removeProductImage, moveProductImage, setProductImageAlt, saveCategory, saveProduct } from "@/lib/services/catalogue";
import { dollarsToCents } from "@/lib/domain/money";
import { checkUpload } from "@/lib/domain/uploads";
import { putObject } from "@/lib/storage";
import type { Variant } from "@/lib/db/types";

const back = "/admin/catalogue";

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
function applyFrenchVariants<V extends Omit<Variant, "id">>(variants: V[], raw: string): V[] {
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
function parseVariants(raw: string): Omit<Variant, "id">[] {
  const rows = raw.split("\n").map((l) => l.trim()).filter(Boolean);
  if (rows.length > 12) throw new DomainError("Up to 12 sizes per product.");
  return rows.map((l) => {
    const [label, servings, price] = l.split("|").map((x) => x?.trim() ?? "");
    if (!label || !price) throw new DomainError("Write each size as: label | servings | price");
    const cents = dollarsToCents(price);
    if (cents <= 0) throw new DomainError("Prices must be positive.");
    return { label, servings, priceCents: cents };
  });
}

export async function saveProductAction(productId: string | null, form: FormData) {
  return runAdmin(back, async (actor) => {
    const d = productSchema.parse(Object.fromEntries(form));
    const catalogue = getRepos().catalogue;
    // Sizes only matter for categories sold online; quote-only categories ignore that field.
    const fixed = (await catalogue.listCategories()).find((c) => c.slug === d.category)?.service === "standard";
    const raw = fixed ? String(form.get("variants") ?? "") : "";
    await saveProduct(catalogue, productId, {
      name: d.name,
      summary: d.summary,
      description: d.description,
      category: d.category,
      variants: raw.trim() ? applyFrenchVariants(parseVariants(raw), d.variantsFr) : [],
      flavours: d.flavours.split(",").map((f) => f.trim()).filter(Boolean).slice(0, 20),
      allowsInscription: form.get("allowsInscription") === "on",
      leadTimeDays: d.leadTimeDays,
      depositBps: d.depositPct === null ? null : Math.round(d.depositPct * 100),
      capacityUnits: d.capacityUnits,
      published: form.get("published") === "on",
      featured: form.get("featured") === "on",
      allergenNote: d.allergenNote,
      fr: frenchProduct(d),
    }, actor);
  }, "Product saved", [CATALOGUE_TAG]);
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
    await addProductImage(getRepos().catalogue, productId, { id: key, src: `/media/${key}`, alt, width: 1200, height: 1500 }, actor);
    const altFr = String(form.get("altFr") ?? "").trim();
    if (altFr) await setProductImageAlt(getRepos().catalogue, productId, key, alt, altFr, actor);
  }, "Photo added", [CATALOGUE_TAG]);
}

export async function moveProductImageAction(productId: string, imageId: string, move: "first" | "up" | "down") {
  return runAdmin(back, async (actor) => {
    if (!["first", "up", "down"].includes(move)) throw new DomainError("Invalid move");
    await moveProductImage(getRepos().catalogue, productId, imageId, move, actor);
  }, move === "first" ? "Main photo updated" : "Photo order updated", [CATALOGUE_TAG]);
}

export async function saveProductImageAltAction(productId: string, imageId: string, form: FormData) {
  return runAdmin(back, async (actor) => {
    await setProductImageAlt(getRepos().catalogue, productId, imageId, String(form.get("alt") ?? ""), String(form.get("altFr") ?? ""), actor);
  }, "Photo description saved", [CATALOGUE_TAG]);
}

export async function removeProductImageAction(productId: string, imageId: string) {
  return runAdmin(back, async (actor) => {
    await removeProductImage(getRepos().catalogue, productId, imageId, actor);
  }, "Photo removed from the product", [CATALOGUE_TAG]);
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
    await saveCategory(getRepos().catalogue, categoryId, { ...d, fr, published: form.get("published") === "on" }, actor);
  }, "Category saved", [CATALOGUE_TAG]);
}
