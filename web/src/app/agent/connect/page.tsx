// /agent/connect?code=ABCD-1234 - confirming the code shown by the desktop app (macOS / Linux).
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import { getL } from "@/lib/lang";
import { findPair, normalizeCode } from "@/lib/agent-pair";
import { NO_INDEX } from "@/lib/seo";
import ConnectForm from "./ConnectForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Połącz aplikację z kontem", "Connect the app to your account"), robots: NO_INDEX };
}

export default async function ConnectPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const raw = (await searchParams).code ?? "";
  const code = normalizeCode(raw);
  const { lang, L } = await getL();
  const pair = code ? await findPair(code) : null;
  const state = !code ? "enter" : !pair ? "unknown" : pair.approved ? "used" : pair.expired ? "expired" : "confirm";

  return (
    <AppShell path={code ? `/agent/connect?code=${encodeURIComponent(code)}` : "/agent/connect"}>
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
        <ConnectForm lang={lang} code={code ?? ""} device={pair?.device ?? null} state={state} />
      </div>
    </AppShell>
  );
}
