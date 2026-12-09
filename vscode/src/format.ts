// Numbers and comparisons shared by the status bar and notifications; the same formatting as
// WaterLadder (web/src/app/bucket/WaterLadder.tsx).
import { localeOf, pick, type Lang } from "@/lib/i18n";
import { VESSELS, type VesselDef } from "@/app/bucket/vessels";

const KM3 = 1e12;

export function formatter(lang: Lang) {
  const L = pick(lang);
  const locale = localeOf(lang);
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 });
  const vol = (l: number) => (l >= KM3 ? `${fmt(l / KM3)} km³` : l > 0 && l < 0.01 ? `<${fmt(0.01)} l` : `${fmt(l)} l`);
  const name = (v: VesselDef) => L(v.pl, v.en);
  /** "4,96 × szklanka": the biggest container not larger than the amount (a glass for small ones) */
  const compare = (l: number) => {
    if (l <= 0) return "";
    const v = [...VESSELS].reverse().find(x => x.litres <= l) ?? VESSELS[0];
    return `${fmt(l / v.litres)} × ${name(v).toLowerCase()}`;
  };
  return { L, fmt, vol, name, compare };
}

/** how many containers the whole history has filled, and the next one with its progress */
export function progress(total: number) {
  const unlocked = VESSELS.filter(v => total >= v.litres).length;
  const next = VESSELS[unlocked] ?? null;
  return { unlocked, next, frac: next ? total / next.litres : 1 };
}

export { VESSELS };
