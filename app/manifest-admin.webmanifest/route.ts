/** Owner dashboard app (home screen), separate from the public site's app: its own name and icon. */
export function GET() {
  return Response.json(
    {
      id: "/admin",
      name: "Rosy Cake Admin",
      short_name: "RC Admin",
      start_url: "/admin",
      scope: "/",
      display: "standalone",
      background_color: "#FFE3EF",
      theme_color: "#BB2258",
      icons: [
        { src: "/icons/admin-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/admin-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/admin-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
