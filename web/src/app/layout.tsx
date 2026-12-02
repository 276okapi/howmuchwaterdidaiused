import type { Metadata } from "next";
import "./globals.css";
import { APP_NAME } from "@/lib/brand.mjs";
import { THEME_BOOT } from "@/lib/theme";
import { getLang } from "@/lib/lang";
import { LANG_COOKIE, LANG_KEY } from "@/lib/i18n";
import { seoCopy, siteUrl } from "@/lib/seo";

const LANG_BOOT = `(function(){try{
var l=localStorage.getItem(${JSON.stringify(LANG_KEY)});
if(l==="pl"||l==="en"){
document.documentElement.lang=l;
if(!/(?:^|;\\s*)${LANG_COOKIE}=(pl|en)\\b/.test(document.cookie)){
document.cookie="${LANG_COOKIE}="+l+"; path=/; max-age=31536000; samesite=lax";
}
}
}catch(e){}})();`;

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const copy = seoCopy(lang);
  return {
    metadataBase: siteUrl(),
    applicationName: APP_NAME,
    title: {
      default: copy.defaultTitle,
      template: `%s · ${APP_NAME}`,
    },
    description: copy.shortDesc,
    keywords: [
      "ile wody zużywa AI",
      "zużycie wody AI",
      "ślad wodny AI",
      "AI water footprint",
      "AI water usage tracker",
      "Claude Code tracker",
      "statystyki promptów AI",
      "koszt tokenów AI",
      "howmuchwaterdidaiused",
    ],
    authors: [
      { name: "Jakub Sikora", url: "https://sikorajakub.pl/" },
      { name: "Piotr Sokolski", url: "https://asujamuto.pl/" },
    ],
    creator: "Jakub Sikora, Piotr Sokolski",
    openGraph: {
      type: "website",
      siteName: APP_NAME,
      locale: lang === "en" ? "en_US" : "pl_PL",
      alternateLocale: lang === "en" ? ["pl_PL"] : ["en_US"],
      title: copy.defaultTitle,
      description: copy.shortDesc,
      url: "/",
    },
    twitter: {
      card: "summary_large_image",
      title: copy.defaultTitle,
      description: copy.shortDesc,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // the theme script sets data-theme before React loads, hence suppressHydrationWarning
    <html lang={await getLang()} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
