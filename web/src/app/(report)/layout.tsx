// /dashboard, /days and /prompts share this layout, so the report frame stays loaded
// while the menu switches between its views.
import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { getLastAgentPing, hasTurns } from "@/lib/turns";
import AppShell from "@/components/AppShell";
import ReportFrame from "./ReportFrame";
import EmptyGlass from "./EmptyGlass";
import WaitForData from "./WaitForData";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Raport", "Report"), robots: NO_INDEX };
}

export default async function ReportLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  // a cheap EXISTS check: this layout runs on every visit to the report
  const hasData = session ? await hasTurns(session.user.id) : false;
  const pinged = session && !hasData ? !!(await getLastAgentPing(session.user.id).catch(() => null)) : false;
  const { lang, L } = await getL();
  const systems = [
    { os: "windows", name: "Windows", hint: L("instalator, minuta", "installer, a minute") },
    { os: "macos", name: "macOS", hint: L("aplikacja lub jedno polecenie", "app or one command") },
    { os: "linux", name: "Linux", hint: L("jedno polecenie w terminalu", "one terminal command") },
  ];

  return (
    <AppShell path="/dashboard" full={hasData}>
      {hasData ? (
        <ReportFrame title={L("Raport", "Report")} />
      ) : (
        <div className="empty-state">
          <EmptyGlass />
          <h1>{L("Nie ma jeszcze danych", "No data yet")}</h1>
          <p>
            {L(
              "Raport pojawi się, gdy webhook wyśle statystyki z komputera, na którym pracujesz z asystentem AI.",
              "The report appears once the webhook sends stats from the computer where you work with your AI assistant.",
            )}
          </p>
          {pinged ? (
            <p className="muted">
              {L(
                "Webhook już się odezwał. Wyślij prompt w Claude Code, Codeksie albo Cursorze, a dane pojawią się przy najbliższej synchronizacji.",
                "The webhook has already called in. Send a prompt in Claude Code, Codex or Cursor and the data shows up at the next sync.",
              )}
            </p>
          ) : (
            <>
              <h2 className="empty-step-title">{L("Krok 1: na czym pracujesz?", "Step 1: what do you work on?")}</h2>
              <div className="empty-os">
                {systems.map(s => (
                  <Link key={s.os} className="empty-os-card" href={`/webhook?os=${s.os}`}>
                    <b>{s.name}</b>
                    <span>{s.hint}</span>
                  </Link>
                ))}
              </div>
              <ol className="empty-steps">
                <li><b>{L("Pracuj z AI jak zwykle", "Work with AI as usual")}</b><span>{L("Claude Code, Codex, Cursor: webhook liczy w tle", "Claude Code, Codex, Cursor: the webhook counts in the background")}</span></li>
                <li><b>{L("Patrz, jak szklanka się napełnia", "Watch the glass fill up")}</b><span>{L("pierwsze dane po kilku minutach", "first data within minutes")}</span></li>
              </ol>
            </>
          )}
          <WaitForData lang={lang} pinged={pinged} />
        </div>
      )}
      {children}
    </AppShell>
  );
}
