import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

// Public pages, each in both languages: English without a parameter (also x-default), Polish with
// ?lang=pl (src/proxy.ts). Every entry lists both versions, as search engines expect for hreflang.
const PAGES: { path: string; changeFrequency: "weekly" | "monthly"; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/start", changeFrequency: "weekly", priority: 0.9 },
  { path: "/about", changeFrequency: "weekly", priority: 0.9 },
  { path: "/methodology", changeFrequency: "monthly", priority: 0.8 },
  { path: "/register", changeFrequency: "monthly", priority: 0.7 },
  { path: "/login", changeFrequency: "monthly", priority: 0.6 },
  { path: "/support", changeFrequency: "monthly", priority: 0.5 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.4 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteUrl().origin;
  const now = new Date();
  return PAGES.flatMap(({ path, changeFrequency, priority }) => {
    const en = `${origin}${path}`;
    const pl = `${origin}${path}?lang=pl`;
    const alternates = { languages: { en, pl, "x-default": en } };
    return [
      { url: en, lastModified: now, changeFrequency, priority, alternates },
      { url: pl, lastModified: now, changeFrequency, priority: Math.round(priority * 90) / 100, alternates },
    ];
  });
}
