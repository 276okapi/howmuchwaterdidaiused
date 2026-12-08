import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = siteUrl().origin;
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/about", "/methodology", "/support", "/share/", "/login", "/register", "/privacy"],
        disallow: [
          "/api/",
          "/dashboard",
          "/days",
          "/prompts",
          "/friends",
          "/groups",
          "/ranking",
          "/agent",
          "/webhook",
          "/account",
          "/about-app",
          "/welcome",
          "/forgot-password",
          "/reset-password",
          "/report",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
