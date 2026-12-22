"use server";

import { runAdmin } from "@/lib/admin/run";
import { storeFor } from "@/lib/db/repos";
import { checkUpload } from "@/lib/domain/uploads";
import { putObject } from "@/lib/storage";
import { DomainError, newId } from "@/lib/services/common";
import { deleteRecipe, saveRecipe, setRecipeCover, type RecipeInput } from "@/lib/services/recipes";

const fields = ["locale", "title", "slug", "summary", "prepMinutes", "cookMinutes", "servings", "ingredients", "steps", "tips", "tags", "videoUrl", "coverAlt", "translationOf", "publish"] as const;

/** Create or update one recipe (one language). A new recipe opens its own page so a photo can be added. */
export async function saveRecipeAction(id: string | null, form: FormData) {
  const input = Object.fromEntries(fields.map((k) => [k, String(form.get(k) ?? "")])) as RecipeInput;
  return runAdmin(
    id ? `/admin/recipes/${id}` : "/admin/recipes/new",
    async (actor) => (await storeFor({ recipes: true })).tx((s) => saveRecipe(s, id, input, actor).id),
    "Recipe saved",
    [],
    (savedId) => `/admin/recipes/${String(savedId)}`,
  );
}

export async function uploadRecipeCoverAction(id: string, form: FormData) {
  return runAdmin(`/admin/recipes/${id}`, async (actor) => {
    const file = form.get("image");
    if (!(file instanceof File) || file.size === 0) throw new DomainError("Choose a photo.");
    const data = new Uint8Array(await file.arrayBuffer());
    const check = checkUpload({ size: file.size, type: file.type }, data.subarray(0, 16));
    if (!check.ok) throw new DomainError(check.reason);
    const key = newId("img");
    await putObject("catalogue", key, data, check.type);
    await (await storeFor({ recipes: true })).tx((s) => setRecipeCover(s, id, `/media/${key}`, String(form.get("coverAlt") ?? ""), actor));
  }, "Photo added");
}

export async function deleteRecipeAction(id: string) {
  return runAdmin("/admin/recipes", async (actor) => {
    await (await storeFor({ recipes: true })).tx((s) => deleteRecipe(s, id, actor));
  }, "Recipe deleted");
}
