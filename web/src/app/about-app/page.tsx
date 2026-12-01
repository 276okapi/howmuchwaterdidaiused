import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { getGlobalStats } from "@/lib/global-stats";
import { localeOf, pick, type Lang } from "@/lib/i18n";
import { getL } from "@/lib/lang";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: `${L("O aplikacji", "About the app")} · howmuchwaterdidaiused` };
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

const CREATORS = [
  {
    initials: "PS",
    name: "Piotr Sokolski",
    url: "https://asujamuto.pl/",
    displayUrl: "asujamuto.pl",
  },
  {
    initials: "JS",
    name: "Jakub Sikora",
    url: "https://sikorajakub.pl/",
    displayUrl: "sikorajakub.pl",
  },
] as const;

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
                "Łączne statystyki wszystkich użytkowników oraz twórcy projektu.",
                "Aggregate statistics across all users and the people behind the project.",
              )}
            </p>
          </div>
        </header>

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

        <section className="card about-creators-card" aria-labelledby="about-us-heading">
          <h2 id="about-us-heading">{L("O nas", "About us")}</h2>
          <p className="muted about-creators-lead">
            {L(
              "Aplikacja howmuchwaterdidaiused to wspólny twór Piotra Sokolskiego i Jakuba Sikory.",
              "howmuchwaterdidaiused was created together by Piotr Sokolski and Jakub Sikora.",
            )}
          </p>
          <div className="creators-grid">
            {CREATORS.map(c => (
              <a
                key={c.url}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="creator-card"
              >
                <span className="friend-avatar" aria-hidden="true">{c.initials}</span>
                <span className="creator-meta">
                  <strong className="creator-name">{c.name}</strong>
                  <span className="creator-url">{c.displayUrl}</span>
                </span>
                <svg
                  className="creator-ext"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </a>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
