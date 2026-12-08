import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "YearShipped",
    short_name: "YearShipped",
    description: "Your year in code from any GitHub username.",
    start_url: "/",
    display: "standalone",
    background_color: "#0A0B10",
    theme_color: "#0A0B10",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
