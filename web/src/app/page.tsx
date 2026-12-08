import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getL } from "@/lib/lang";
import { seoCopy } from "@/lib/seo";
import LandingPage from "./LandingPage";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getL();
  const copy = seoCopy(lang);
  return { title: { absolute: copy.defaultTitle }, description: copy.shortDesc, alternates: { canonical: "/" } };
}

// Signed in -> the report; everybody else sees the landing page.
export default async function Home() {
  const session = await getSession().catch(() => null);
  if (session) redirect("/dashboard");
  return <LandingPage />;
}
