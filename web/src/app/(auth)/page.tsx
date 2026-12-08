// The home page (/) is the sign-in screen: the same as /login, with the site's main title. Signed-in users
// go straight to their report. The longer introduction lives at /start, linked from the jug on the left.
import type { Metadata } from "next";
import { getLang } from "@/lib/lang";
import { seoCopy } from "@/lib/seo";
import LoginPage from "./login/page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = seoCopy(await getLang());
  return { title: { absolute: copy.defaultTitle }, description: copy.shortDesc, alternates: { canonical: "/" } };
}

export default LoginPage;
