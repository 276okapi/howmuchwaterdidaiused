// /dashboard, /days and /prompts share this layout, so the report frame stays loaded
// while the menu switches between its views.
import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { getTurns } from "@/lib/turns";
import AppShell from "@/components/AppShell";
import ReportFrame from "./ReportFrame";
import EmptyGlass from "./EmptyGlass";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Raport", "Report"), robots: NO_INDEX };
}

export default async function ReportLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const hasData = session ? (await getTurns(session.user.id)).length > 0 : false;
  const { L } = await getL();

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
          <ol className="empty-steps">
            <li><b>{L("Zainstaluj webhook", "Install the webhook")}</b><span>{L("minuta, bez uprawnień administratora", "a minute, no admin rights")}</span></li>
            <li><b>{L("Pracuj z AI jak zwykle", "Work with AI as usual")}</b><span>{L("webhook liczy wszystko w tle", "the webhook counts in the background")}</span></li>
            <li><b>{L("Patrz, jak szklanka się napełnia", "Watch the glass fill up")}</b><span>{L("pierwsze dane po kilku minutach", "first data within minutes")}</span></li>
          </ol>
          <p><Link className="btn btn-primary" href="/webhook">{L("Zainstaluj webhook", "Install the webhook")}</Link></p>
        </div>
      )}
      {children}
    </AppShell>
  );
}
