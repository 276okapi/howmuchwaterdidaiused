import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/brand.mjs";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: "howmuchwater",
    description: "Track how much water, tokens, cost, and time your AI assistant work uses.",
    start_url: "/",
    display: "standalone",
    background_color: "#f9f9f7",
    theme_color: "#1a86c4",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
