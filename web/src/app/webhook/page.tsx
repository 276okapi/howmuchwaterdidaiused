import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getLastAgentPing, getLastIngest } from "@/lib/turns";
import AppShell from "@/components/AppShell";
import AgentSetup from "../agent/AgentSetup";
import { getL } from "@/lib/lang";
import { localeOf } from "@/lib/i18n";
import { availableDesktopFiles } from "@/lib/agent-desktop";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Webhook",
  robots: NO_INDEX,
};

export default async function WebhookPage({ searchParams }: { searchParams: Promise<{ os?: string }> }) {
  const session = await getSession();
  const osParam = (await searchParams).os;
  const initialOs = osParam === "macos" || osParam === "linux" ? osParam : "windows";
  const [last, ping] = session
    ? await Promise.all([getLastIngest(session.user.id), getLastAgentPing(session.user.id).catch(() => null)])
    : [null, null];
  const latest = last && ping ? (ping > last ? ping : last) : last ?? ping;
  const { lang, L } = await getL();

  return (
    <AppShell path="/webhook" wide>
      <div className="agent-page">
        <header className="page-head">
          <div>
            <h1>Webhook</h1>
            <p className="sub">
              {L(
                "Mały program na Twoim komputerze: co jakiś czas liczy statystyki pracy z asystentem AI i wysyła je na to konto.",
                "A small program on your computer: every so often it counts the stats of your work with an AI assistant and sends them to this account.",
              )}
            </p>
          </div>
          <div className={latest ? "agent-status ok" : "agent-status"}>
            <span className="dot" aria-hidden />
            {latest ? (
              <>
                {last && (!ping || last >= ping)
                  ? L("Ostatnie dane", "Last data")
                  : L("Ostatnia synchronizacja", "Last sync")}
                : {new Date(latest).toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short" })}
              </>
            ) : (
              <>{L("Nie dotarły jeszcze żadne dane", "No data has arrived yet")}</>
            )}
          </div>
        </header>
        <AgentSetup lang={lang} initialOs={initialOs} desktop={availableDesktopFiles().map(f => ({ file: f.file, os: f.os, label: lang === "en" ? f.en : f.pl }))} />
      </div>
    </AppShell>
  );
}
