import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { socialProviderStatus } from "@/lib/auth-options.mjs";
import AuthForm from "../AuthForm";
import AuthShell from "../AuthShell";
import { getLang } from "@/lib/lang";
import { APP_NAME } from "@/lib/brand.mjs";
import { localeAlternates, localePath, ogLocale, seoCopy } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const copy = seoCopy(lang);
  return {
    title: copy.registerTitle,
    description: copy.registerDesc,
    alternates: localeAlternates("/register", lang),
    openGraph: {
      title: `${copy.registerTitle} · ${APP_NAME}`,
      description: copy.registerDesc,
      url: localePath("/register", lang), ...ogLocale(lang),
    },
  };
}

export default async function RegisterPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <AuthShell>
      <Suspense>
        <AuthForm mode="register" providers={socialProviderStatus()} lang={await getLang()} />
      </Suspense>
    </AuthShell>
  );
}
