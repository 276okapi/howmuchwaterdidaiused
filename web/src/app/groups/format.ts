import { localeOf, type Lang } from "@/lib/i18n";

export function fmtLitres(l: number, lang: Lang): string {
  const loc = localeOf(lang);
  if (l > 0 && l < 0.01) return lang === "en" ? "< 0.01 l" : "< 0,01 l";
  if (l >= 100) return `${Math.round(l).toLocaleString(loc)} l`;
  return `${l.toLocaleString(loc, { maximumFractionDigits: l >= 10 ? 1 : 2 })} l`;
}

export function fmtCount(n: number, lang: Lang): string {
  return Math.round(n).toLocaleString(localeOf(lang));
}

export function fmtHours(seconds: number, lang: Lang): string {
  if (!seconds || seconds <= 0) return "–";
  const hours = Math.max(0.1, seconds / 3600);
  return `${hours.toLocaleString(localeOf(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;
}

export function fmtDurationLong(seconds: number, lang: Lang): string {
  if (!seconds || seconds <= 0) return lang === "en" ? "no streak yet" : "brak ciągu";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function fmtDateTime(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short" });
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.trim().slice(0, 2) || "?").toUpperCase();
}
