// /agent/connect?code=ABCD-1234 - confirming the code shown by the desktop app (macOS / Linux).
import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand.mjs";
import AppShell from "@/components/AppShell";
import LangSwitch from "@/components/LangSwitch";
import { getL } from "@/lib/lang";
import { findPair, normalizeCode } from "@/lib/agent-pair";
import { NO_INDEX } from "@/lib/seo";
import ConnectForm from "./ConnectForm";
import "@/components/app.css";
import "@/app/try/try.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Połącz aplikację z kontem", "Connect the app to your account"), robots: NO_INDEX };
}

export default async function ConnectPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const raw = (await searchParams).code ?? "";
  const code = normalizeCode(raw);
  const [{ lang, L }, session] = await Promise.all([getL(), getSession()]);
  const isGuest = Boolean((session?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous);
  const pair = code ? await findPair(code) : null;
  const state = !code ? "enter" : !pair ? "unknown" : pair.approved ? "used" : pair.expired ? "expired" : "confirm";

  const content = (
    <div className="connect-page">
      <header className="page-head">
        <div>
          <h1>{L("Połącz aplikację z kontem", "Connect the app to your account")}</h1>
          <p className="sub">
            {L(
              "Aplikacja howmuchwaterdidaiused na komputerze pokazuje kod. Jeśli to ten sam kod, potwierdź, a aplikacja dostanie klucz Twojego konta.",
              "The howmuchwaterdidaiused app on your computer shows a code. If it is the same code, confirm, and the app gets your account key.",
            )}
          </p>
        </div>
      </header>
      <ConnectForm lang={lang} code={code ?? ""} device={pair?.device ?? null} state={state} returnTo={isGuest ? "/try" : "/webhook"} />
    </div>
  );

  if (isGuest) {
    return (
      <div className="try-page">
        <header className="try-top">
          <Link className="try-brand" href="/try">
            <span className="app-drop" aria-hidden />
            <span>{APP_NAME}</span>
          </Link>
          <div className="try-top-right">
            <LangSwitch lang={lang} />
            <Link className="try-top-link" href="/try">{L("Wróć", "Back")}</Link>
          </div>
        </header>
        <main className="try-main">{content}</main>
      </div>
    );
  }

  return (
    <AppShell path={code ? `/agent/connect?code=${encodeURIComponent(code)}` : "/agent/connect"}>
      {content}
    </AppShell>
  );
}
