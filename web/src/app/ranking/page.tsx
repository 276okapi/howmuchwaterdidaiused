import type { Metadata } from "next";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { EFFICIENCY_MIN_PROMPTS, getLeaderboard, isMetric, isPeriod, type Metric, type Period } from "@/lib/leaderboard";
import { getUnit } from "@/lib/profile";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";
import { fmtCount } from "../groups/format";
import RankingSettings from "./RankingSettings";
import ShareCard from "./ShareCard";
import { getShareToken } from "@/lib/share";
import { siteUrl } from "@/lib/seo";
import { fmtPerPrompt, fmtWater } from "@/lib/units.mjs";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Ranking", "Ranking"), robots: NO_INDEX };
}

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ period?: string; metric?: string }> }) {
  const session = await getSession();
  const { lang, L } = await getL();
  const sp = await searchParams;
  const period: Period = isPeriod(sp.period) ? sp.period : "week";
  // the default view rewards using less water per prompt, not using more
  const metric: Metric = isMetric(sp.metric) ? sp.metric : "efficiency";
  const efficiency = metric === "efficiency";
  const board = session ? await getLeaderboard(session.user.id, period, metric) : null;
  const shareToken = session ? await getShareToken(session.user.id).catch(() => null) : null;
  const metrics: { id: Metric; label: string }[] = [
    { id: "efficiency", label: L("Najoszczędniej", "Most efficient") },
    { id: "litres", label: L("Najwięcej wody", "Most water") },
  ];
  const unit = await getUnit(session?.user.id);
  const fmtLpp = (l: number) => fmtPerPrompt(l, lang, unit);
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
              {fmtWater(board.sea.filledLitres, lang, unit)} / {fmtWater(board.sea.litres, lang, unit)} · {pctText(board.sea.pct)}
            </p>
            <p>
              {board.me.prompts > 0 && (
              <>
                {L("Twoja średnia w tym okresie", "Your average this period")}: <b>{fmtLpp(board.me.litresPerPrompt)}</b> {L("na prompt", "per prompt")} ·{" "}
              </>
            )}
            {L("Twój wkład", "Your share")}: <b>{pctText(board.me.seaPct)}</b> {L("morza", "of the sea")}
            </p>
          </section>

          <section className="card" aria-labelledby="board-heading">
            <div className="ranking-head">
              <nav className="ranking-tabs" aria-label={L("Rodzaj rankingu", "Ranking type")}>
                {metrics.map(m => (
                  <Link key={m.id} href={`/ranking?metric=${m.id}&period=${period}`} aria-current={m.id === metric ? "page" : undefined}>
                    {m.label}
                  </Link>
                ))}
              </nav>
              <nav className="ranking-tabs" aria-label={L("Okres", "Period")}>
                {tabs.map(t => (
                  <Link key={t.id} href={`/ranking?metric=${metric}&period=${t.id}`} aria-current={t.id === period ? "page" : undefined}>
                    {t.label}
                  </Link>
                ))}
              </nav>
            </div>
            <h2 id="board-heading" className="ranking-sub">
              {efficiency
                ? L(`Najmniej wody na prompt (min. ${EFFICIENCY_MIN_PROMPTS} promptów w okresie)`, `Least water per prompt (at least ${EFFICIENCY_MIN_PROMPTS} prompts in the period)`)
                : L("Najwięcej wody w sumie", "Most water in total")}
            </h2>
            {board.rows.length === 0 ? (
              <p className="muted">{L("Nikt jeszcze nie dołączył do rankingu w tym okresie.", "Nobody has joined the ranking for this period yet.")}</p>
            ) : (
              <table className="ranking-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{L("Pseudonim", "Nickname")}</th>
                    {efficiency && <th scope="col" className="num">{L("Na prompt", "Per prompt")}</th>}
                    <th scope="col" className="num">{L("Woda", "Water")}</th>
                    <th scope="col" className="num">{L("Prompty", "Prompts")}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.rows.map(r => (
                    <tr key={`${r.rank}-${r.nickname}`} className={r.isMe ? "me" : undefined}>
                      <td>{r.rank}</td>
                      <td>{r.nickname}{r.isMe && <span className="group-tag"> {L("(Ty)", "(You)")}</span>}</td>
                      {efficiency && <td className="num"><b>{fmtLpp(r.litresPerPrompt)}</b></td>}
                      <td className="num">{fmtWater(r.litres, lang, unit)}</td>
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
                  : L(`Nie jesteś w rankingu. Twoje zużycie w tym okresie: ${fmtWater(board.me.litres, lang, unit)}.`, `You are not in the ranking. In this period you used ${fmtWater(board.me.litres, lang, unit)}.`)}
            </p>
          </section>

          <section className="card" aria-labelledby="ranking-settings-heading">
            <h2 id="ranking-settings-heading">{L("Twój udział w rankingu", "Your ranking settings")}</h2>
            <RankingSettings lang={lang} optIn={board.me.optIn} nickname={board.me.nickname} />
          </section>

          <section className="card" aria-labelledby="share-heading">
            <h2 id="share-heading">{L("Pochwal się", "Share it")}</h2>
            <ShareCard lang={lang} origin={siteUrl().origin} token={shareToken} />
          </section>

          <p className="muted ranking-note">
            {L(
              "Woda liczona jest na serwerze z liczby tokenów, tym samym przelicznikiem dla wszystkich. Nieprawdopodobne wyniki (bardzo duże tury lub dni) nie liczą się do rankingu, ale widzisz je w swoim raporcie.",
              "Water is computed on the server from token counts, with one conversion for everybody. Implausible results (very large turns or days) do not count in the ranking, but you still see them in your report.",
            )}{" "}
            <Link href="/methodology">{L("Jak liczymy wodę", "How we estimate water")}</Link>
          </p>
        </>
      )}
    </AppShell>
  );
}
