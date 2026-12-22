// /try - guest flow without side menu: download/pair the agent with an anonymous user session,
// watch the report appear, and optionally upgrade to a full account to keep data across devices.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { socialProviderStatus } from "@/lib/auth-options.mjs";
import { getLastAgentPing, getLastIngest, hasTurns } from "@/lib/turns";
import { availableDesktopFiles } from "@/lib/agent-desktop";
import { APP_NAME } from "@/lib/brand.mjs";
import { getL } from "@/lib/lang";
import { localeOf } from "@/lib/i18n";
import { NO_INDEX } from "@/lib/seo";
import LangSwitch from "@/components/LangSwitch";
import AgentSetup from "../agent/AgentSetup";
import WaitForData from "../(report)/WaitForData";
import { TryStartButton } from "./TryActions";
import TrySaveCarousel from "./TrySaveCarousel";
import "@/components/app.css";
import "./try.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Wypróbuj bez konta", "Try without an account"), robots: NO_INDEX };
}

export default async function TryPage({ searchParams }: { searchParams: Promise<{ os?: string }> }) {
  const session = await getSession();
  const isAnon = Boolean((session?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous);
  if (session && !isAnon) redirect("/dashboard");

  const { lang, L } = await getL();
  const osParam = (await searchParams).os;
  const initialOs = osParam === "macos" || osParam === "linux" ? osParam : "windows";

  if (!session) {
    return (
      <div className="try-page">
        <header className="try-top">
          <Link className="try-brand" href="/">
            <span className="app-drop" aria-hidden />
            <span>{APP_NAME}</span>
          </Link>
          <div className="try-top-right">
            <LangSwitch lang={lang} />
            <Link className="try-top-link" href="/login">{L("Zaloguj się", "Sign in")}</Link>
          </div>
        </header>
        <main className="try-start-wrap">
          <section className="card try-start">
            <h1>{L("Wypróbuj bez konta", "Try without an account")}</h1>
            <p>
              {L(
                "Utworzymy tymczasowego użytkownika zapisanego w ciasteczku tej przeglądarki. Pobierzesz instalator i zobaczysz swój raport — a jeśli zechcesz, później zamienisz to w pełne konto.",
                "We will create a temporary user remembered by a cookie in this browser. Download the installer and see your report — and turn it into a full account later if you want.",
              )}
            </p>
            <TryStartButton lang={lang} />
            <Link className="try-top-link" href="/">{L("Wróć do logowania", "Back to sign in")}</Link>
          </section>
        </main>
      </div>
    );
  }

  const hasData = await hasTurns(session.user.id);
  const [last, ping] = hasData
    ? [null, null]
    : await Promise.all([
        getLastIngest(session.user.id),
        getLastAgentPing(session.user.id).catch(() => null),
      ]);
  const latest = last && ping ? (ping > last ? ping : last) : last ?? ping;

  return (
    <div className="try-page">
      <header className="try-top">
        <Link className="try-brand" href="/try">
          <span className="app-drop" aria-hidden />
          <span>{APP_NAME}</span>
        </Link>
        <div className="try-top-right">
          <LangSwitch lang={lang} />
          {!hasData && <Link className="try-top-link" href="/login?next=/dashboard">{L("Zaloguj się", "Sign in")}</Link>}
        </div>
      </header>

      {hasData ? (
        <div className="try-dashboard">
          <iframe className="try-frame" src="/report/view#pulpit" title={L("Raport", "Report")} />
          <TrySaveCarousel lang={lang} providers={socialProviderStatus()} />
        </div>
      ) : (
        <main className="try-main">
          <header className="page-head">
            <div>
              <h1>{L("Podłącz webhook i zobacz swoje dane", "Connect the webhook to see your data")}</h1>
              <p className="sub">
                {L(
                  "Działasz jako anonimowy użytkownik — nie musisz zakładać konta, żeby pobrać instalator i zobaczyć raport.",
                  "You are browsing as an anonymous user — no account is needed to download the installer and view your report.",
                )}
              </p>
            </div>
            <div className={latest ? "agent-status ok" : "agent-status"}>
              <span className="dot" aria-hidden />
              {latest ? (
                <>
                  {L("Ostatnia synchronizacja", "Last sync")}:{" "}
                  {new Date(latest).toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short" })}
                </>
              ) : (
                <>{L("Nie dotarły jeszcze żadne dane", "No data has arrived yet")}</>
              )}
            </div>
          </header>
          <AgentSetup
            lang={lang}
            initialOs={initialOs}
            desktop={availableDesktopFiles().map(f => ({ file: f.file, os: f.os, label: lang === "en" ? f.en : f.pl }))}
          />
          <div className="try-wait">
            <WaitForData lang={lang} pinged={!!ping} />
            <p className="try-cookie-note">
              {L("Twoja sesja jest zapisana w cookie. ", "Your session is saved in a cookie. ")}
              <Link href="/register?next=/dashboard">{L("Załóż konto później albo od razu", "Create an account anytime")}</Link>
            </p>
          </div>
        </main>
      )}
    </div>
  );
}
