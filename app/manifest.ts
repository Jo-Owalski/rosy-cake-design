import type { MetadataRoute } from "next";

/** Public site app (home screen): opens the storefront in the visitor's language. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Rosy Cake Design",
    short_name: "Rosy Cake",
    description: "Cakes and pastries made to order in Calgary · Gâteaux et pâtisseries sur commande à Calgary",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FFF7FB",
    theme_color: "#FFF7FB",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
