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

export function fmtDateTime(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short" });
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.trim().slice(0, 2) || "?").toUpperCase();
}
