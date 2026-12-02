"use client";
// Large-scale community water tank card (Olympic pool -> Lake Michigan -> Pacific Ocean)
// mirroring the main dashboard's tank card on a macro scale.
import { useId, useState } from "react";
import { localeOf, pick, type Lang } from "@/lib/i18n";

type MacroId = "olympic" | "morskie" | "sniardwy" | "michigan" | "baltic" | "pacific";

type MacroLevel = {
  id: MacroId;
  litres: number;
  pl: string;
  en: string;
  sizePl: string;
  sizeEn: string;
  shortPl: string;
  shortEn: string;
};

const MACRO_LEVELS: readonly MacroLevel[] = [
  {
    id: "olympic",
    litres: 2_500_000,
    pl: "Basen olimpijski",
    en: "Olympic pool",
    sizePl: "2,5 mln l",
    sizeEn: "2.5M l",
    shortPl: "Basen",
    shortEn: "Pool",
  },
  {
    id: "morskie",
    litres: 9_940_000_000,
    pl: "Morskie Oko",
    en: "Morskie Oko",
    sizePl: "9,94 mld l",
    sizeEn: "9.94B l",
    shortPl: "Morskie Oko",
    shortEn: "Morskie Oko",
  },
  {
    id: "sniardwy",
    litres: 660_000_000_000,
    pl: "Jezioro Śniardwy",
    en: "Lake Śniardwy",
    sizePl: "0,66 km³",
    sizeEn: "0.66 km³",
    shortPl: "Śniardwy",
    shortEn: "Śniardwy",
  },
  {
    id: "michigan",
    litres: 4_918_000_000_000_000,
    pl: "Jezioro Michigan",
    en: "Lake Michigan",
    sizePl: "4 918 km³",
    sizeEn: "4,918 km³",
    shortPl: "Michigan",
    shortEn: "Michigan",
  },
  {
    id: "baltic",
    litres: 21_700_000_000_000_000,
    pl: "Morze Bałtyckie",
    en: "Baltic Sea",
    sizePl: "21 700 km³",
    sizeEn: "21,700 km³",
    shortPl: "Bałtyk",
    shortEn: "Baltic",
  },
  {
    id: "pacific",
    litres: 710_000_000_000_000_000_000,
    pl: "Ocean Spokojny",
    en: "Pacific Ocean",
    sizePl: "710 mln km³",
    sizeEn: "710M km³",
    shortPl: "Pacyfik",
    shortEn: "Pacific",
  },
];

// Custom basin clip paths (b) + water range (t..w) + backdrop tint (m) + silhouette details (d)
const SHAPES: Record<MacroId, { b: string; t: number; w: number; m: string; d: string }> = {
  olympic: {
    b: "M4 16H60V42H4Z",
    t: 16,
    w: 42,
    m: "#4fb3e6",
    d: "M4 22.5H60M4 29H60M4 35.5H60M7 16V12H11V16M53 16V12H57V16",
  },
  morskie: {
    b: "M10 22Q22 20 32 22Q44 24 54 22L50 38Q32 45 14 38Z",
    t: 21,
    w: 43,
    m: "#62b9db",
    d: "M3 25L15 8L25 21M22 17L33 5L44 21M40 16L51 7L61 25",
  },
  sniardwy: {
    b: "M6 21Q19 18 32 21Q45 24 58 20L54 37Q41 44 24 41Q12 43 8 34Z",
    t: 19,
    w: 43,
    m: "#68c7ce",
    d: "M4 21Q14 14 26 19M38 19Q50 13 60 20M16 18V12M19 18V13",
  },
  michigan: {
    b: "M18 6Q28 5 35 12Q42 20 40 31Q39 41 31 44Q22 44 19 35Q16 24 14 14Q14 8 18 6Z",
    t: 6,
    w: 44,
    m: "#4ea8de",
    d: "M18 6Q28 5 35 12Q42 20 40 31Q39 41 31 44Q22 44 19 35Q16 24 14 14Q14 8 18 6Z",
  },
  baltic: {
    b: "M14 15Q25 8 36 14Q46 18 56 17Q58 26 49 30Q44 38 33 41Q20 43 12 37Q8 26 14 15Z",
    t: 11,
    w: 42,
    m: "#3f9fd6",
    d: "M14 15Q25 8 36 14Q46 18 56 17Q58 26 49 30Q44 38 33 41Q20 43 12 37Q8 26 14 15Z",
  },
  pacific: {
    b: "M32 5A19 19 0 1 0 32 43A19 19 0 1 0 32 5Z",
    t: 5,
    w: 43,
    m: "#2c82c9",
    d: "M13 24H51M32 5Q22 24 32 43M32 5Q42 24 32 43",
  },
};

function fmtLitres(l: number, lang: Lang): string {
  const loc = localeOf(lang);
  if (l > 0 && l < 0.01) return lang === "en" ? "< 0.01 l" : "< 0,01 l";
  if (l >= 100) return `${Math.round(l).toLocaleString(loc)} l`;
  return `${l.toLocaleString(loc, { maximumFractionDigits: l >= 10 ? 1 : 2 })} l`;
}

function fmtExactPercent(ratio: number, lang: Lang): string {
  if (ratio <= 0) return "0%";
  if (ratio >= 1) return "100%";
  const pct = ratio * 100;
  const loc = localeOf(lang);
  if (pct >= 0.01) {
    return `${pct.toLocaleString(loc, { maximumSignificantDigits: 3 })}%`;
  }
  const zeros = Math.max(0, Math.floor(-Math.log10(pct)));
  const decimals = Math.min(20, zeros + 2);
  let s = pct.toFixed(decimals).replace(/0+$/, "").replace(/\.$/, "");
  if (lang !== "en") s = s.replace(".", ",");
  return `${s}%`;
}

function MacroSvg({
  id,
  frac,
  className,
}: {
  id: MacroId;
  frac: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const shape = SHAPES[id];
  const clamped = Math.max(0, Math.min(1, frac));
  // Show a subtle visible sliver of water at the bottom when total > 0 even at macro scale
  const visualFrac = clamped > 0 && clamped < 0.04 ? 0.04 : clamped;
  const y = shape.w - (shape.w - shape.t) * visualFrac;
  const amp = visualFrac >= 0.999 || visualFrac <= 0 ? 0 : 1.3;
  let wave = `M-8 ${y.toFixed(2)}`;
  for (let x = -8; x < 72; x += 8) wave += ` q4 ${-amp} 8 0`;
  wave += " V52 H-8Z";

  return (
    <svg className={className} viewBox="0 0 64 48" aria-hidden="true">
      <defs>
        <clipPath id={`mc-${uid}`}>
          <path d={shape.b} />
        </clipPath>
        <linearGradient id={`mg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5cbfe9" />
          <stop offset="100%" stopColor="var(--water)" />
        </linearGradient>
      </defs>
      <path d={shape.b} fill={shape.m} fillOpacity={0.22} />
      <g clipPath={`url(#mc-${uid})`}>
        <path d={wave} fill={`url(#mg-${uid})`} />
        {visualFrac > 0 && (
          <path
            d={`M-8 ${(y + 2).toFixed(2)} H72`}
            stroke="#ffffff"
            strokeOpacity={0.45}
            strokeWidth={1.2}
            fill="none"
          />
        )}
      </g>
      <path d={shape.b} fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinejoin="round" />
      <path d={shape.d} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" opacity={0.65} />
    </svg>
  );
}

export default function MacroTankCard({ totalLitres, lang }: { totalLitres: number; lang: Lang }) {
  const L = pick(lang);
  const nextIdx = MACRO_LEVELS.findIndex(lv => lv.litres > totalLitres);
  const defaultIdx = nextIdx === -1 ? MACRO_LEVELS.length - 1 : nextIdx;
  const [selectedIdx, setSelectedIdx] = useState<number>(defaultIdx);

  const active = MACRO_LEVELS[selectedIdx] ?? MACRO_LEVELS[0];
  const ratio = Math.max(0, totalLitres / active.litres);
  const pctNum = Math.min(100, ratio * 100);
  const barWidth = ratio > 0 && pctNum < 2 ? 2 : pctNum;
  const pctLabel = fmtExactPercent(ratio, lang);
  const name = lang === "en" ? active.en : active.pl;
  const size = lang === "en" ? active.sizeEn : active.sizePl;
  const remaining = Math.max(0, active.litres - totalLitres);

  return (
    <section className="card macro-tank-card" aria-labelledby="macro-tank-heading">
      <div className="macro-tank-head">
        <h2 id="macro-tank-heading">{L("Wspólny zbiornik (skala makro)", "Community water tank (macro scale)")}</h2>
        <div className="macro-tank-total">
          <b>{fmtLitres(totalLitres, lang)}</b> {L("łącznie", "in total")}
        </div>
      </div>

      <div className="macro-tank-main">
        <MacroSvg id={active.id} frac={ratio} className="macro-vessel-lg" />
        <div className="macro-tank-goal">
          <div className="macro-goal-row">
            <span className="macro-goal-label">
              {ratio >= 1 ? L("Zapełnione", "Filled") : L("Napełniamy", "Now filling")}: <b>{name}</b> · {size}
            </span>
            <strong className="macro-pct">{pctLabel}</strong>
          </div>
          <div className="macro-bar" role="progressbar" aria-valuenow={Number(pctNum.toFixed(4))} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
            <span style={{ width: `${barWidth}%` }} />
          </div>
          <div className="macro-goal-sub">
            {ratio >= 1
              ? L("Poziom osiągnięty przez społeczność.", "Level reached by the community.")
              : L(`Brakuje ${fmtLitres(remaining, lang)}`, `${fmtLitres(remaining, lang)} to go`)}
          </div>
        </div>
      </div>

      <div className="macro-shelf" role="group" aria-label={L("Wybierz skalę porównania", "Choose scale")}>
        {MACRO_LEVELS.map((lv, i) => {
          const lvRatio = totalLitres / lv.litres;
          const got = lvRatio >= 1;
          const cur = i === defaultIdx;
          const selected = i === selectedIdx;
          const lvName = lang === "en" ? lv.en : lv.pl;
          const shortName = lang === "en" ? lv.shortEn : lv.shortPl;
          return (
            <button
              key={lv.id}
              type="button"
              className={`macro-shelf-item${got ? " got" : cur ? " next" : " off"}${selected ? " selected" : ""}`}
              aria-pressed={selected}
              title={`${lvName} (${lang === "en" ? lv.sizeEn : lv.sizePl}) · ${fmtExactPercent(lvRatio, lang)}`}
              onClick={() => setSelectedIdx(i)}
            >
              <MacroSvg id={lv.id} frac={lvRatio} className="macro-vessel-sm" />
              <span className="macro-shelf-name">{shortName}</span>
              <small>{fmtExactPercent(lvRatio, lang)}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
