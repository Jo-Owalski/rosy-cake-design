export type CartLineView = {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  flavour: string | null;
  inscription: string | null;
  name: string;
  slug: string;
  variantLabel: string;
  unitPriceCents: number;
  lineTotalCents: number;
  tone: "rose" | "sage" | "chocolate" | "brass";
  image: { src: string; alt: string } | null;
};
export type CartView = { id: string | null; lines: CartLineView[]; subtotalCents: number; count: number };
