import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteUrl().origin;
  const now = new Date();
  return [
    { url: `${origin}/about`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${origin}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${origin}/register`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];
}
