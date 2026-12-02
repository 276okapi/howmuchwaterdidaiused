"use client";
// Water vessel graphic tucked cleanly below the stats into the bottom-right card frame.
import { useId } from "react";
import type { Lang } from "@/lib/i18n";

export type WaterLevelInput = {
  litry?: number;
  l?: number;
  ikona?: string;
  icon?: string;
  pl?: string;
  en?: string;
};

type VesselDef = { b: string; t: number; w: number; m: string; d?: string; x?: string };

const VESSELS: Record<string, VesselDef> = {
  glass: { b: "M20 6H44L41 44H23Z", t: 8, w: 44, m: "#9fd3f5", d: "M24 12L26 38" },
  bottle: { b: "M28 3H36V10Q42 14 42 20V42Q42 45 39 45H25Q22 45 22 42V20Q22 14 28 10Z", t: 12, w: 45, m: "#7cc4f0", d: "M27 3H37M22 24H42" },
  kettle: { b: "M18 18Q18 12 32 12Q46 12 46 18L48 44H16Z", t: 14, w: 44, m: "#b9c2cc", d: "M23 12Q32 1 41 12M17 26L8 18M29 12V9H35V12" },
  bucket: { b: "M15 14H49L44 44H20Z", t: 14, w: 44, m: "#f08a5d", d: "M15 14Q32 -3 49 14M17 22H47" },
  shower: { b: "M18 14H46V44H18Z", t: 14, w: 44, m: "#a9dcd2", d: "M32 14V4H40M36 4V8M26 20V24M32 20V26M38 20V24" },
  bathtub: { b: "M5 20H59V32Q59 42 48 42H16Q5 42 5 32Z", t: 20, w: 42, m: "#e6e3dc", d: "M13 42L11 46M51 42L53 46M9 20V11H16" },
  baths: { b: "M5 22H59V33Q59 42 48 42H16Q5 42 5 33Z", t: 22, w: 42, m: "#e6e3dc", d: "M13 42L11 46M51 42L53 46M9 22V13H16", x: "×7" },
  barrel: { b: "M19 5Q14 25 19 45H45Q50 25 45 5Z", t: 5, w: 45, m: "#c8935a", d: "M16 15H48M16 35H48" },
  showers: { b: "M18 16H46V44H18Z", t: 16, w: 44, m: "#a9dcd2", d: "M32 16V6H40M36 6V10M26 22V26M32 22V28M38 22V26", x: "×365" },
  gardenpool: { b: "M3 24H61V40Q61 44 57 44H7Q3 44 3 40Z", t: 24, w: 44, m: "#7fd1c7", d: "M50 24V12M56 24V12M50 16H56M50 20H56" },
  ibc: { b: "M10 6H54V39H10Z", t: 6, w: 39, m: "#d9d6cc", d: "M21 6V39M32 6V39M43 6V39M10 22H54M7 39H57V45H7ZM28 6V2H36V6" },
  tanker: { b: "M4 10H40Q46 10 46 17V31H4Z", t: 10, w: 31, m: "#c3c9cf", d: "M46 18H54L60 26V36H46V31M4 31V36H46M10 40A4 4 0 1 0 18 40A4 4 0 1 0 10 40M48 40A4 4 0 1 0 56 40A4 4 0 1 0 48 40" },
  pool25: { b: "M3 16H61V44H3Z", t: 16, w: 44, m: "#5fc0e8", d: "M3 25.5H61M3 34.5H61" },
  olympic: { b: "M2 14H62V44H2Z", t: 14, w: 44, m: "#4fb3e6", d: "M2 21.5H62M2 29H62M2 36.5H62M5 14V10H9V14M55 14V10H59V14" },
};

const DEFAULT_LEVELS = [
  { l: 0.25, icon: "glass", pl: "Szklanka", en: "Glass" },
  { l: 0.5, icon: "bottle", pl: "Butelka", en: "Bottle" },
  { l: 1.7, icon: "kettle", pl: "Czajnik", en: "Kettle" },
  { l: 10, icon: "bucket", pl: "Wiadro", en: "Bucket" },
  { l: 50, icon: "shower", pl: "Prysznic (5 min)", en: "Shower (5 min)" },
  { l: 150, icon: "bathtub", pl: "Wanna", en: "Bathtub" },
  { l: 200, icon: "barrel", pl: "Beczka", en: "Barrel" },
  { l: 1050, icon: "baths", pl: "Tydzień kąpieli", en: "A week of baths" },
  { l: 5600, icon: "gardenpool", pl: "Basen ogrodowy", en: "Garden pool" },
  { l: 18250, icon: "showers", pl: "Rok pryszniców", en: "A year of showers" },
  { l: 500000, icon: "pool25", pl: "Basen szkolny", en: "School pool" },
  { l: 2500000, icon: "olympic", pl: "Basen olimpijski", en: "Olympic pool" },
];

export function resolveTank(totalLitres: number, rawLevels: WaterLevelInput[] | null, lang: Lang) {
  const levels = (Array.isArray(rawLevels) && rawLevels.length
    ? rawLevels.map(v => ({
        l: Number(v.litry ?? v.l ?? 0),
        icon: v.ikona || v.icon || "barrel",
        pl: v.pl || v.en || "",
        en: v.en || v.pl || "",
      }))
    : DEFAULT_LEVELS
  )
    .filter(v => v.l > 0)
    .sort((a, b) => a.l - b.l);

  const idx = levels.findIndex(v => v.l > totalLitres);
  const current = idx === -1 ? levels[levels.length - 1] : levels[idx];
  const frac = idx === -1 ? 1 : Math.max(0, Math.min(1, totalLitres / current.l));
  const label = lang === "en" ? current.en : current.pl;
  return { icon: current.icon, frac, label, targetLitres: current.l };
}

export default function VesselMini({
  totalLitres,
  levels,
  lang,
  large = false,
}: {
  totalLitres: number;
  levels: WaterLevelInput[] | null;
  lang: Lang;
  large?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const tank = resolveTank(totalLitres, levels, lang);
  const v = VESSELS[tank.icon] || VESSELS.barrel;
  const y = v.w - (v.w - v.t) * tank.frac;
  const a = tank.frac >= 0.999 || tank.frac <= 0 ? 0 : 1.4;
  let wave = `M-8 ${y.toFixed(2)}`;
  for (let x = -8; x < 72; x += 8) wave += ` q4 ${-a} 8 0`;
  wave += " V52 H-8Z";
  const pct = Math.round(tank.frac * 100);

  return (
    <div className={large ? "friend-level-footer large" : "friend-level-footer"}>
      <svg className={large ? "friend-vessel-bg large" : "friend-vessel-bg"} viewBox="0 0 64 48" aria-hidden="true">
        <defs>
          <clipPath id={`vc-${uid}`}>
            <path d={v.b} />
          </clipPath>
          <linearGradient id={`vg-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5cbfe9" />
            <stop offset="1" stopColor="var(--water)" />
          </linearGradient>
        </defs>
        <path d={v.b} fill={v.m} fillOpacity={0.34} />
        <g clipPath={`url(#vc-${uid})`}>
          <path d={wave} fill={`url(#vg-${uid})`} fillOpacity={0.9} />
          {tank.frac > 0 && (
            <path d={`M-8 ${(y + 2.5).toFixed(2)} H72`} stroke="#fff" strokeOpacity={0.65} strokeWidth={1.3} fill="none" />
          )}
        </g>
        <path d={v.b} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinejoin="round" opacity={0.82} />
        {v.d && <path d={v.d} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" opacity={0.65} />}
        {v.x && (
          <text x="62" y="9" textAnchor="end" fontSize="8" fontWeight="700" fill="currentColor" opacity={0.75}>
            {v.x}
          </text>
        )}
      </svg>

      <div className="friend-level-info">
        <span className="friend-level-name">{tank.label}</span>
        <span className="friend-level-pct">· {pct}%</span>
      </div>
      <div className="friend-wave-track" aria-hidden="true">
        <div className="friend-wave-fill" style={{ width: `${Math.max(tank.frac > 0 ? 4 : 0, pct)}%` }} />
      </div>
    </div>
  );
}
