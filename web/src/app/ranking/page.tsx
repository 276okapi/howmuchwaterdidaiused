import type { Metadata } from "next";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { getLeaderboard, isPeriod, type Period } from "@/lib/leaderboard";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";
import { fmtCount, fmtLitres } from "../groups/format";
import RankingSettings from "./RankingSettings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Ranking", "Ranking"), robots: NO_INDEX };
}

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const session = await getSession();
  const { lang, L } = await getL();
  const p = (await searchParams).period;
  const period: Period = isPeriod(p) ? p : "week";
  const board = session ? await getLeaderboard(session.user.id, period) : null;
  const tabs: { id: Period; label: string }[] = [
    { id: "week", label: L("7 dni", "7 days") },
    { id: "month", label: L("30 dni", "30 days") },
    { id: "all", label: L("Od początku", "All time") },
  ];
  const pctText = (pct: number) => (pct >= 1 ? pct.toFixed(1) : pct >= 0.001 ? pct.toFixed(3) : pct > 0 ? "<0.001" : "0") + "%";

  return (
    <AppShell path="/ranking">
      <h1>{L("Ranking", "Ranking")}</h1>
      <p className="sub">
        {L(
          "Wszyscy razem napełniamy jedno morze wodą zużytą przez AI. Ranking pokazuje, kto dolał najwięcej. To szacunek, który ma uświadamiać, a nie zachęcać do zużywania wody.",
          "Together we fill one sea with the water used by AI. The ranking shows who added the most. It is an estimate meant to raise awareness, not to encourage using more.",
        )}
      </p>
      {board && (
        <>
          <section className="card sea-card" aria-labelledby="sea-heading">
            <h2 id="sea-heading">{L(board.sea.pl, board.sea.en)}</h2>
            <div className="sea-bar big" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(board.sea.pct)}>
              <span style={{ width: `${Math.max(board.sea.pct, board.sea.filledLitres > 0 ? 0.5 : 0)}%` }} />
            </div>
            <p className="muted">
              {fmtLitres(board.sea.filledLitres, lang)} / {fmtLitres(board.sea.litres, lang)} · {pctText(board.sea.pct)}
            </p>
            <p>
              {L("Twój wkład", "Your share")}: <b>{pctText(board.me.seaPct)}</b> {L("morza", "of the sea")}
            </p>
          </section>

          <section className="card" aria-labelledby="board-heading">
            <div className="ranking-head">
              <h2 id="board-heading">{L("Najwięcej wody", "Most water")}</h2>
              <nav className="ranking-tabs" aria-label={L("Okres", "Period")}>
                {tabs.map(t => (
                  <Link key={t.id} href={`/ranking?period=${t.id}`} aria-current={t.id === period ? "page" : undefined}>
                    {t.label}
                  </Link>
                ))}
              </nav>
            </div>
            {board.rows.length === 0 ? (
              <p className="muted">{L("Nikt jeszcze nie dołączył do rankingu w tym okresie.", "Nobody has joined the ranking for this period yet.")}</p>
            ) : (
              <table className="ranking-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{L("Pseudonim", "Nickname")}</th>
                    <th scope="col" className="num">{L("Woda", "Water")}</th>
                    <th scope="col" className="num">{L("Prompty", "Prompts")}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.rows.map(r => (
                    <tr key={`${r.rank}-${r.nickname}`} className={r.isMe ? "me" : undefined}>
                      <td>{r.rank}</td>
                      <td>{r.nickname}{r.isMe && <span className="group-tag"> {L("(Ty)", "(You)")}</span>}</td>
                      <td className="num">{fmtLitres(r.litres, lang)}</td>
                      <td className="num">{fmtCount(r.prompts, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="muted ranking-me">
              {board.me.optIn && board.me.rank
                ? L(`Twoje miejsce: ${board.me.rank} z ${board.participants}.`, `Your place: ${board.me.rank} of ${board.participants}.`)
                : board.me.optIn
                  ? L("Jesteś w rankingu, ale w tym okresie nie masz jeszcze danych.", "You are in the ranking but have no data for this period yet.")
                  : L(`Nie jesteś w rankingu. Twoje zużycie w tym okresie: ${fmtLitres(board.me.litres, lang)}.`, `You are not in the ranking. In this period you used ${fmtLitres(board.me.litres, lang)}.`)}
            </p>
          </section>

          <section className="card" aria-labelledby="ranking-settings-heading">
            <h2 id="ranking-settings-heading">{L("Twój udział w rankingu", "Your ranking settings")}</h2>
            <RankingSettings lang={lang} optIn={board.me.optIn} nickname={board.me.nickname} />
          </section>

          <p className="muted ranking-note">
            {L(
              "Woda liczona jest na serwerze z liczby tokenów, tym samym przelicznikiem dla wszystkich. Nieprawdopodobne wyniki (bardzo duże tury lub dni) nie liczą się do rankingu, ale widzisz je w swoim raporcie.",
              "Water is computed on the server from token counts, with one conversion for everybody. Implausible results (very large turns or days) do not count in the ranking, but you still see them in your report.",
            )}
          </p>
        </>
      )}
    </AppShell>
  );
}
