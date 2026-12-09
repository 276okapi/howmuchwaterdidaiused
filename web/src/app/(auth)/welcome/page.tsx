import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";
import AuthShell from "../AuthShell";
import WelcomeForm from "./WelcomeForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Kilka słów o Tobie", "A little about you"), robots: NO_INDEX };
}

// only same-site paths after saving
const safeNext = (n?: string) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard");

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await getSession();
  const { next } = await searchParams;
  if (!session) redirect(`/login?next=${encodeURIComponent("/welcome")}`);
  const [profile, { lang }] = await Promise.all([getProfile(session.user.id), getL()]);
  // sign-up without a name stores the e-mail's local part as the name: no greeting by name then
  const name = (session.user.name || "").trim();
  const firstName = name && name !== session.user.email.split("@")[0] ? name.split(" ")[0] : "";
  return (
    <AuthShell mobileFormFirst>
      <WelcomeForm lang={lang} next={safeNext(next)} initial={profile} name={firstName} />
    </AuthShell>
  );
}
