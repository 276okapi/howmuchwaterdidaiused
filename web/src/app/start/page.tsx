import type { Metadata } from "next";
import { getL } from "@/lib/lang";
import { seoCopy } from "@/lib/seo";
import LandingPage from "../LandingPage";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getL();
  const copy = seoCopy(lang);
  return { title: { absolute: copy.defaultTitle }, description: copy.shortDesc, alternates: { canonical: "/start" } };
}

// /start: what the site is, how it works, who we are. The home page (/) is the sign-in screen, which
// links here; signed-in users can read this page too.
export default async function StartPage() {
  return <LandingPage />;
}
