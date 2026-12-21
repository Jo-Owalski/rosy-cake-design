"use server";

// Adapted from vercel/commerce components/cart/actions.ts (MIT): cart id in an
// http-only cookie, mutations as server actions, then revalidate.
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { storeFor } from "@/lib/db/repos";
import { addToCart, updateCartLine } from "@/lib/services/cart";
import { DomainError } from "@/lib/services/common";
import { requestLocale, translateError } from "@/lib/i18n/server";

const CART_COOKIE = "rcd_cart";

const addSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  flavour: z.string().max(60).optional().transform((v) => v || null),
  inscription: z.string().max(60).optional().transform((v) => v?.trim() || null),
});

export async function addItem(_prev: string | undefined, form: FormData): Promise<string | undefined> {
  const parsed = addSchema.safeParse(Object.fromEntries(form));
  const locale = await requestLocale();
  if (!parsed.success) return translateError("Please choose a size.", locale);
  const jar = await cookies();
  try {
    const current = jar.get(CART_COOKIE)?.value;
    const id = await addToCart(await storeFor({ cartIds: current ? [current] : [], catalogue: true }), current, parsed.data);
    jar.set(CART_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  } catch (e) {
    return translateError(e instanceof DomainError ? e.message : "Could not add to cart.", locale);
  }
  revalidatePath("/", "layout");
  return "added";
}

export async function setLineQuantity(lineId: string, quantity: number) {
  const id = (await cookies()).get(CART_COOKIE)?.value;
  if (!id) return;
  await updateCartLine(await storeFor({ cartIds: [id] }), id, lineId, quantity);
  revalidatePath("/", "layout");
}

export async function cartIdFromCookie() {
  return (await cookies()).get(CART_COOKIE)?.value;
}

export async function forgetCart() {
  (await cookies()).delete(CART_COOKIE);
}
