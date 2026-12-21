import type { MetadataRoute } from "next";

/** Web app manifest: name, colours and icon when the site is added to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Rosy Cake Design",
    short_name: "Rosy Cake",
    start_url: "/",
    display: "standalone",
    background_color: "#FFF7FB",
    theme_color: "#FFF7FB",
    icons: [{ src: "/brand/logo.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
