import type { Metadata } from "next";
import PublicShell from "@/components/PublicShell";
import { getL } from "@/lib/lang";
import { APP_NAME } from "@/lib/brand.mjs";
import { localeAlternates, localePath, ogLocale, seoCopy } from "@/lib/seo";
import PolicyPl from "./policy-pl";
import PolicyEn from "./policy-en";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getL();
  const copy = seoCopy(lang);
  return {
    title: copy.privacyTitle,
    description: copy.privacyDesc,
    alternates: localeAlternates("/privacy", lang),
    openGraph: {
      title: `${copy.privacyTitle} · ${APP_NAME}`,
      description: copy.privacyDesc,
      url: localePath("/privacy", lang), ...ogLocale(lang),
    },
  };
}

export default async function PrivacyPage() {
  const { lang } = await getL();
  return <PublicShell>{lang === "en" ? <PolicyEn /> : <PolicyPl />}</PublicShell>;
}
