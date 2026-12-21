import "server-only";
import { cookies } from "next/headers";
import { storeFor } from "@/lib/db/repos";
import { cartView, getCart } from "@/lib/services/cart";
import type { CartView } from "@/components/cart/types";
import type { Locale } from "@/lib/i18n/config";

export async function loadCart(locale: Locale = "en"): Promise<CartView> {
  const id = (await cookies()).get("rcd_cart")?.value;
  if (!id) return (await storeFor({})).read((s) => cartView(s, null, locale));
  return (await storeFor({ cartIds: [id], catalogue: true })).read((s) => cartView(s, getCart(s, id), locale));
}
