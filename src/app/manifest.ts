import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CivicShield",
    short_name: "CivicShield",
    description: "Report and track civic hazards in Durgapur and Burdwan.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#18181b",
    icons: [
      { src: "/shield-192.png", sizes: "192x192", type: "image/png" },
      { src: "/shield-512.png", sizes: "512x512", type: "image/png" },
      { src: "/shield-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
