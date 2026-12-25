import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SafeSteps AI - Panduan Darurat Gempa",
    short_name: "SafeSteps AI",
    description:
      "Deteksi bahaya gempa otomatis berbasis GPS dan panduan keselamatan darurat yang tetap bisa dibuka tanpa sinyal.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#171717",
    lang: "id",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
