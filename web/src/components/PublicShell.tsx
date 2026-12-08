// Frame for public pages (about, privacy policy): readable without signing in.
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand.mjs";
import { getL } from "@/lib/lang";
import HeartIcon from "./HeartIcon";
import LangSwitch from "./LangSwitch";
import "./public.css";

export default async function PublicShell({ children }: { children: React.ReactNode }) {
  const session = await getSession().catch(() => null);
  const { lang, L } = await getL();
  return (
    <div className="pub">
      <header className="pub-top">
        <Link href={session ? "/dashboard" : "/"} className="pub-brand">
          <span className="pub-drop" aria-hidden />
          {APP_NAME}
        </Link>
        <nav className="pub-nav">
          <Link href="/start">{L("O projekcie", "About the project")}</Link>
          <Link href="/about">{L("Co jest w środku", "What's inside")}</Link>
          <Link href="/methodology">{L("Jak liczymy", "Methodology")}</Link>
          <Link href="/support" className="pub-support">
            <HeartIcon size={14} />
            {L("Wesprzyj nas", "Support us")}
          </Link>
          <LangSwitch lang={lang} />
          {session ? (
            <Link href="/dashboard" className="btn btn-primary">{L("Przejdź do raportu", "Go to your report")}</Link>
          ) : (
            <Link href="/login" className="btn btn-primary">{L("Zaloguj się", "Sign in")}</Link>
          )}
        </nav>
      </header>
      <main className="pub-main">{children}</main>
      <footer className="pub-foot">
        <span>{APP_NAME}</span>
        <Link href="/start">{L("O projekcie", "About the project")}</Link>
        <Link href="/about">{L("Co jest w środku", "What's inside")}</Link>
        <Link href="/methodology">{L("Jak liczymy wodę", "How we estimate water")}</Link>
        <Link href="/start#o-nas">{L("O nas", "About us")}</Link>
        <Link href="/support">{L("Wesprzyj nas", "Support us")}</Link>
        <Link href="/privacy">{L("Polityka prywatności", "Privacy policy")}</Link>
      </footer>
    </div>
  );
}
