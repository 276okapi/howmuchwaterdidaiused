// Landing page (/) on wide screens: the empty side margin becomes a tall measuring jug fixed to the right
// edge of the window (it does not scroll). Example prompts appear near the top, turn into drops and fall
// into the water, each with a ripple. Pure CSS; on narrower screens HeroGlass shows beside the headline
// instead (public.css switches between the two).
import Link from "next/link";
import type { L as LFn } from "@/lib/i18n";

// one wave period is 600 units wide; the path holds two periods so it can loop by -50% (as on /login)
const WAVE = "M0 30 C150 0 150 60 300 30 S450 0 600 30 S750 60 900 30 S1050 0 1200 30 V80 H0 Z";

// graduations every 60 px from the bottom, a label every 0,5 l (the same scale as the /login jug)
const STEP = 60;

export default function LandingSide({ L }: { L: LFn }) {
  const prompts = [
    { text: L("Napraw ten błąd", "Fix this bug"), litres: L("+0,04 l", "+0.04 l"), x: "34%" },
    { text: L("Napisz do tego testy", "Write tests for this"), litres: L("+0,12 l", "+0.12 l"), x: "62%" },
    { text: L("Wyjaśnij ten kod", "Explain this code"), litres: L("+0,07 l", "+0.07 l"), x: "46%" },
    { text: L("Zrefaktoruj ten moduł", "Refactor this module"), litres: L("+0,21 l", "+0.21 l"), x: "56%" },
  ];
  const marks = Array.from({ length: 24 }, (_, i) => {
    const n = i + 1;
    return { bottom: n * STEP, label: n % 2 === 0 ? L(`${(n / 4).toLocaleString("pl-PL")} l`, `${n / 4} l`) : null };
  });
  const scale = (cls: string) => (
    <div className={cls} aria-hidden>
      {marks.map(m => (
        <div key={m.bottom} className={m.label ? "mark major" : "mark"} style={{ bottom: m.bottom }}>
          {m.label && <span>{m.label}</span>}
        </div>
      ))}
    </div>
  );

  return (
    <aside className="landing-side" aria-label={L("Ile wody zużywają prompty", "How much water prompts use")}>
      {scale("ls-scale")}

      <div className="ls-lanes" aria-hidden>
        {prompts.map((p, i) => (
          <div key={i} className="ls-lane" style={{ "--i": i, left: p.x } as React.CSSProperties}>
            <span className="ls-chip">
              {p.text}
              <b>{p.litres}</b>
            </span>
            <span className="ls-drop" />
            <span className="ls-ripple" />
          </div>
        ))}
      </div>

      <div className="ls-water" aria-hidden>
        <svg className="ls-wave back" viewBox="0 0 1200 80" preserveAspectRatio="none"><path d={WAVE} /></svg>
        <svg className="ls-wave front" viewBox="0 0 1200 80" preserveAspectRatio="none"><path d={WAVE} /></svg>
        <div className="ls-body" />
        {[18, 41, 63, 82].map((x, i) => (
          <span key={x} className="ls-bubble" style={{ left: `${x}%`, "--b": i } as React.CSSProperties} />
        ))}
        {/* the same scale again, white, seen only under water */}
        {scale("ls-scale under")}
      </div>

      <p className="ls-note">
        {L("Przykładowe prompty. Liczymy ok. 100 l wody na milion tokenów odpowiedzi modelu.", "Example prompts. We count about 100 l of water per million output tokens.")}{" "}
        <Link href="/methodology">{L("Jak liczymy?", "How?")}</Link>
      </p>
    </aside>
  );
}
