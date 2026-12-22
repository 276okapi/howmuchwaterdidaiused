import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { socialProviderStatus } from "@/lib/auth-options.mjs";
import AuthForm from "../AuthForm";
import AuthShell from "../AuthShell";
import { getLang } from "@/lib/lang";
import { APP_NAME } from "@/lib/brand.mjs";
import { jsonLdScript, localeAlternates, localePath, ogLocale, seoCopy, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const copy = seoCopy(lang);
  return {
    title: copy.loginTitle,
    description: copy.loginDesc,
    alternates: localeAlternates("/login", lang),
    openGraph: {
      title: `${copy.loginTitle} · ${APP_NAME}`,
      description: copy.loginDesc,
      url: localePath("/login", lang), ...ogLocale(lang),
    },
  };
}

export default async function LoginPage() {
  const session = await getSession();
  const isGuest = Boolean((session?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous);
  if (session && !isGuest) redirect("/dashboard");
  const lang = await getLang();
  const copy = seoCopy(lang);
  const ld = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: APP_NAME,
    url: `${siteUrl().origin}/login`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Windows, macOS, Linux",
    description: copy.loginDesc,
    offers: { "@type": "Offer", price: "0", priceCurrency: "PLN" },
  };
  return (
    <AuthShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />
      <Suspense>
        <AuthForm mode="login" providers={socialProviderStatus()} lang={lang} isGuest={isGuest} />
      </Suspense>
    </AuthShell>
  );
}
