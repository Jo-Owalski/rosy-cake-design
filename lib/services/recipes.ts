import { z } from "zod";
import type { DbState, Recipe } from "@/lib/db/types";
import { audit, DomainError, newId } from "./common";

/** URL slug from a French or English title: accents dropped (gâteau → gateau), words joined by "-". */
export function recipeSlug(title: string) {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
    .replace(/-$/, "");
}

/** One item per non-empty line (ingredients, steps); list markers like "-", "•" or "1." are removed. */
export function lines(raw: string, max = 60) {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, max)
    .map((l) => l.slice(0, 400));
}

/** Videos come from her own channels only (YouTube, TikTok, Instagram, Facebook), https. */
export function isRecipeVideoUrl(raw: string) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    return u.protocol === "https:" && ["youtube.com", "youtu.be", "tiktok.com", "instagram.com", "facebook.com"].some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const minutes = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(0).max(1440).nullable()).optional();

export const recipeInput = z.object({
  locale: z.enum(["en", "fr"]),
  title: z.string().trim().min(2, "Give the recipe a title.").max(120),
  slug: z.string().trim().max(80).default(""),
  summary: z.string().trim().max(300).default(""),
  prepMinutes: minutes,
  cookMinutes: minutes,
  servings: z.string().trim().max(60).default(""),
  ingredients: z.string().max(12_000).default(""),
  steps: z.string().max(20_000).default(""),
  tips: z.string().trim().max(4000).default(""),
  tags: z.string().max(300).default(""),
  videoUrl: z.string().trim().max(300).default("").refine((v) => !v || isRecipeVideoUrl(v), "Use a https link to YouTube, TikTok, Instagram or Facebook."),
  coverAlt: z.string().trim().max(160).default(""),
  translationOf: z.string().trim().max(60).default(""),
  publish: z.enum(["draft", "published"]).default("draft"),
});
export type RecipeInput = z.input<typeof recipeInput>;

/**
 * Creates or updates a recipe (one language). Publishing needs at least one ingredient and one
 * step. The slug is unique per language; the link to the other language is optional and must point
 * to a recipe in the other language.
 */
export function saveRecipe(s: DbState, id: string | null, raw: RecipeInput, actor: string, now = new Date()): Recipe {
  const d = recipeInput.parse(raw);
  const list = (s.recipes ??= []);
  const existing = id ? list.find((r) => r.id === id) : undefined;
  if (id && !existing) throw new DomainError("Recipe not found");
  if (existing && existing.locale !== d.locale) throw new DomainError("A recipe keeps its language. Write the other language as its own recipe.");
  const ingredients = lines(d.ingredients);
  const steps = lines(d.steps, 40);
  if (d.publish === "published" && (!ingredients.length || !steps.length)) throw new DomainError("Add at least one ingredient and one step before publishing.", "invalid", ingredients.length ? "steps" : "ingredients");
  const slug = recipeSlug(d.slug || d.title) || newId("r").slice(2);
  if (list.some((r) => r.locale === d.locale && r.slug === slug && r.id !== existing?.id)) throw new DomainError("Another recipe in this language already uses this web address.", "invalid", "slug");
  let translationOf: string | null = null;
  if (d.translationOf) {
    const other = list.find((r) => r.id === d.translationOf);
    if (!other || other.locale === d.locale) throw new DomainError("Link to a recipe written in the other language.", "invalid", "translationOf");
    translationOf = other.id;
  }
  const tags = [...new Set(d.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12).map((t) => t.slice(0, 30));
  const stamp = now.toISOString();
  const fields = {
    locale: d.locale, slug, title: d.title, summary: d.summary, prepMinutes: d.prepMinutes ?? null, cookMinutes: d.cookMinutes ?? null, servings: d.servings,
    ingredients, steps, tips: d.tips, tags, videoUrl: d.videoUrl || null, coverAlt: d.coverAlt, translationOf, status: d.publish,
  } as const;
  let r: Recipe;
  if (existing) {
    Object.assign(existing, fields, { updatedAt: stamp, publishedAt: d.publish === "published" ? existing.publishedAt ?? stamp : existing.publishedAt });
    r = existing;
  } else {
    r = { id: newId("rcp"), coverPath: null, createdAt: stamp, updatedAt: stamp, publishedAt: d.publish === "published" ? stamp : null, ...fields };
    list.push(r);
  }
  // Keep the link symmetric: the other version points back (only if it has no link yet).
  if (translationOf) {
    const other = list.find((x) => x.id === translationOf)!;
    if (!other.translationOf) other.translationOf = r.id;
  }
  audit(s, actor, existing ? "recipe.update" : "recipe.create", r.id, { locale: r.locale, status: r.status });
  return r;
}

export function setRecipeCover(s: DbState, id: string, coverPath: string | null, coverAlt: string, actor: string) {
  const r = (s.recipes ?? []).find((x) => x.id === id);
  if (!r) throw new DomainError("Recipe not found");
  r.coverPath = coverPath;
  if (coverAlt.trim()) r.coverAlt = coverAlt.trim().slice(0, 160);
  r.updatedAt = new Date().toISOString();
  audit(s, actor, "recipe.cover", r.id, {});
}

export function deleteRecipe(s: DbState, id: string, actor: string) {
  const list = s.recipes ?? [];
  const r = list.find((x) => x.id === id);
  if (!r) throw new DomainError("Recipe not found");
  for (const x of list) if (x.translationOf === id) x.translationOf = null;
  s.recipes = list.filter((x) => x.id !== id);
  audit(s, actor, "recipe.delete", id, { locale: r.locale });
}

/** Published recipes of one language, newest first. */
export function publishedRecipes(s: Readonly<DbState>, locale: "en" | "fr") {
  return (s.recipes ?? []).filter((r) => r.locale === locale && r.status === "published").sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
}

/** A published recipe and, when linked and published, its other-language version (for hreflang). */
export function recipePage(s: Readonly<DbState>, locale: "en" | "fr", slug: string) {
  const r = (s.recipes ?? []).find((x) => x.locale === locale && x.slug === slug && x.status === "published");
  if (!r) return null;
  const other = (s.recipes ?? []).find((x) => x.status === "published" && x.locale !== locale && (x.id === r.translationOf || x.translationOf === r.id)) ?? null;
  return { recipe: r, other };
}

