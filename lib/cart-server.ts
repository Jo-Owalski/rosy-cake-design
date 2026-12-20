import "server-only";
import { cookies } from "next/headers";
import { getStore } from "@/lib/db";
import { cartView, getCart } from "@/lib/services/cart";
import type { CartView } from "@/components/cart/types";

export async function loadCart(): Promise<CartView> {
  const id = (await cookies()).get("rcd_cart")?.value;
  return getStore().read((s) => cartView(s, getCart(s, id)));
}
