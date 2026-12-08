// /bucket: totals of all users, under the 3D scene (moved here from the old /about-app page).
import type { GlobalStats } from "@/lib/global-stats";
import { localeOf, pick, type Lang } from "@/lib/i18n";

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

export default function CommunityTotals({ stats, lang }: { stats: GlobalStats; lang: Lang }) {
  const L = pick(lang);
  const loc = localeOf(lang);
  const bottles = Math.round(stats.totalLitres / 0.5);
  return (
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
          <span className="about-kpi-sub">{L("aktywna praca asystenta", "active assistant time")}</span>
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
          <span className="about-kpi-sub">{L("przeanalizowane tury", "analysed turns")}</span>
        </div>
      </div>
    </section>
  );
}
