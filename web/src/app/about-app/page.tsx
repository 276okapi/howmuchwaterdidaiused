import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { getGlobalStats } from "@/lib/global-stats";
import { localeOf, pick, type Lang } from "@/lib/i18n";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";
import MacroTankCard from "./MacroTankCard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("O aplikacji", "About the app"), robots: NO_INDEX };
}

function fmtLitres(l: number, lang: Lang): string {
  const loc = localeOf(lang);
  if (l > 0 && l < 0.01) return lang === "en" ? "< 0.01 l" : "< 0,01 l";
  if (l >= 100) return `${Math.round(l).toLocaleString(loc)} l`;
  return `${l.toLocaleString(loc, { maximumFractionDigits: l >= 10 ? 1 : 2 })} l`;
}

function fmtDuration(sec: number, lang: Lang): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${s % 60} s`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  const d = Math.floor(h / 24);
  const remH = h % 24;
  if (lang === "en") return `${d} d ${remH} h`;
  return `${d} ${d === 1 ? "dzień" : "dni"} ${remH} h`;
}

function pluralBottles(n: number, lang: Lang): string {
  if (lang === "en") return n === 1 ? "bottle" : "bottles";
  const abs = Math.abs(n);
  if (abs === 1) return "butelka";
  const d = abs % 10;
  const h = abs % 100;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? "butelki" : "butelek";
}

export default async function AboutAppPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fabout-app");
  const { lang } = await getL();
  const L = pick(lang);
  const loc = localeOf(lang);
  const stats = await getGlobalStats();
  const bottles = Math.round(stats.totalLitres / 0.5);

  return (
    <AppShell path="/about-app">
      <div className="about-app-page">
        <header className="page-head">
          <div>
            <h1>{L("O aplikacji", "About the app")}</h1>
            <p className="sub">
              {L(
                "Łączne statystyki wszystkich użytkowników.",
                "Aggregate statistics across all users.",
              )}
            </p>
          </div>
        </header>

        <MacroTankCard totalLitres={stats.totalLitres} lang={lang} />

        <section className="card sea-card" aria-labelledby="sea-heading">
          <h2 id="sea-heading">{L(stats.sea.pl, stats.sea.en)}</h2>
          <div className="sea-bar big" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stats.sea.pct)}>
            <span style={{ width: `${Math.max(stats.sea.pct, stats.totalLitres > 0 ? 0.5 : 0)}%` }} />
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            {fmtLitres(stats.totalLitres, lang)} / {fmtLitres(stats.sea.litres, lang)} ·{" "}
            {stats.sea.pct.toLocaleString(loc, { maximumFractionDigits: stats.sea.pct < 1 ? 3 : 1 })}% ·{" "}
            <Link className="link-btn" href="/ranking">{L("Zobacz ranking", "See the ranking")}</Link>
          </p>
        </section>

        <section className="card about-stats-card" aria-labelledby="community-stats-heading">
          <h2 id="community-stats-heading">{L("Statystyki wszystkich użytkowników", "Community totals")}</h2>
          <div className="about-kpis">
            <div className="about-kpi water">
              <span className="about-kpi-label">{L("Zużyta woda w sumie", "Total water used")}</span>
              <strong className="about-kpi-val">{fmtLitres(stats.totalLitres, lang)}</strong>
              <span className="about-kpi-sub">
                ~{bottles.toLocaleString(loc)} {pluralBottles(bottles, lang)} 0,5 l
              </span>
            </div>

            <div className="about-kpi">
              <span className="about-kpi-label">{L("Łączny czas pracy agenta AI", "Total AI agent active time")}</span>
              <strong className="about-kpi-val">{fmtDuration(stats.totalSeconds, lang)}</strong>
              <span className="about-kpi-sub">
                {L("aktywna praca asystenta", "active assistant time")}
              </span>
            </div>

            <div className="about-kpi">
              <span className="about-kpi-label">{L("Użytkownicy", "Users")}</span>
              <strong className="about-kpi-val">{stats.users.toLocaleString(loc)}</strong>
              <span className="about-kpi-sub">
                {L(`z danymi: ${stats.activeUsers.toLocaleString(loc)}`, `with data: ${stats.activeUsers.toLocaleString(loc)}`)}
              </span>
            </div>

            <div className="about-kpi">
              <span className="about-kpi-label">{L("Prompty w sumie", "Total prompts")}</span>
              <strong className="about-kpi-val">{stats.prompts.toLocaleString(loc)}</strong>
              <span className="about-kpi-sub">
                {L("przeanalizowane tury", "analysed turns")}
              </span>
            </div>
          </div>
        </section>

        <section className="about-us-note" aria-labelledby="about-us-heading">
          <h2 id="about-us-heading">{L("O nas", "About us")}</h2>
          <p>
            <span>
              Jakub Sikora (
              <a href="https://sikorajakub.pl/" target="_blank" rel="noopener noreferrer">
                sikorajakub.pl
              </a>
              )
            </span>
            <span className="about-us-sep" aria-hidden="true">·</span>
            <span>
              Piotr Sokolski (
              <a href="https://asujamuto.pl/" target="_blank" rel="noopener noreferrer">
                asujamuto.pl
              </a>
              )
            </span>
          </p>
        </section>
      </div>
    </AppShell>
  );
}
