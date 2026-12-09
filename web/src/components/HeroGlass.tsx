// Landing page (/): a glass of water beside the headline. Example prompts appear above it, turn into
// drops and fall in, each with a ripple. Pure SVG + CSS (no script), so it costs nothing to render; with
// reduced motion the glass is simply full and the prompts sit still.
import Link from "next/link";
import type { L as LFn } from "@/lib/i18n";

// the glass, in the SVG's own units (viewBox 0 0 260 330): wide rim, narrower rounded bottom
const GLASS = "M14 18 L246 18 L214 300 Q211 318 193 318 L67 318 Q49 318 46 300 Z";
const SURFACE = 118; // where the water settles

/** A wave strip twice as wide as the glass, so sliding it by one glass width loops seamlessly. */
function wave(y: number, amp: number, period: number, width: number) {
  let d = `M0 ${y}`;
  for (let x = 0, up = true; x < width; x += period / 2, up = !up) {
    const h = period / 4;
    d += ` C${x + h} ${up ? y - amp : y + amp} ${x + h} ${up ? y - amp : y + amp} ${x + period / 2} ${y}`;
  }
  return `${d} V340 H0 Z`;
}
const WAVE_BACK = wave(SURFACE - 4, 5, 130, 520);
const WAVE_FRONT = wave(SURFACE, 6, 260 / 3, 520);
// where each prompt falls, in the SVG's units from the middle of the glass
const LANES = [-30, 26, -4];

// graduations along the right wall of the glass: y of the line, and its label (every other one)
const MARKS = [
  { y: 268, label: null },
  { y: 218, label: ["0,25 l", "0.25 l"] },
  { y: 168, label: null },
  { y: 118, label: ["0,5 l", "0.5 l"] },
  { y: 68, label: null },
] as const;

export default function HeroGlass({ L }: { L: LFn }) {
  const prompts = [
    { text: L("Napraw ten błąd", "Fix this bug"), litres: L("+0,04 l", "+0.04 l") },
    { text: L("Napisz do tego testy", "Write tests for this"), litres: L("+0,12 l", "+0.12 l") },
    { text: L("Wyjaśnij ten kod", "Explain this code"), litres: L("+0,07 l", "+0.07 l") },
  ];
  return (
    <figure className="hero-glass">
      <div className="hero-glass-stage" aria-hidden>
        {prompts.map((p, i) => (
          <div key={i} className="hero-drop-lane" style={{ "--i": i, "--x": LANES[i] } as React.CSSProperties}>
            <span className="hero-chip">
              {p.text}
              <b>{p.litres}</b>
            </span>
            <span className="hero-drop" />
          </div>
        ))}

        <svg className="hero-glass-svg" viewBox="0 0 260 330" role="presentation">
          <defs>
            <clipPath id="hero-glass-clip">
              <path d={GLASS} />
            </clipPath>
            <linearGradient id="hero-water" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--hg-water)" />
              <stop offset="1" stopColor="var(--hg-deep)" />
            </linearGradient>
            <linearGradient id="hero-shine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity=".28" />
              <stop offset=".5" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>

          <g clipPath="url(#hero-glass-clip)">
            <path d={GLASS} className="hero-glass-fill" />
            <g className="hero-water">
              <path d={WAVE_BACK} className="hero-wave back" />
              <path d={WAVE_FRONT} className="hero-wave front" fill="url(#hero-water)" />
              {[38, 92, 150, 196].map((x, i) => (
                <circle key={x} className="hero-bubble" cx={x + 20} cy={300} r={2 + (i % 2)} style={{ "--b": i } as React.CSSProperties} />
              ))}
            </g>
            {/* one ripple per falling prompt, timed with its lane */}
            {prompts.map((_, i) => (
              <ellipse key={i} className="hero-ripple" cx={130 + LANES[i]} cy={SURFACE} rx="34" ry="6" style={{ "--i": i } as React.CSSProperties} />
            ))}
            <path d="M28 24 L58 24 L70 300 L52 300 Z" fill="url(#hero-shine)" />
          </g>

          {MARKS.map(m => (
            <g key={m.y} className="hero-mark">
              <line x1={m.label ? 214 : 222} x2="236" y1={m.y} y2={m.y} transform={`translate(${(m.y - 18) * -0.11} 0)`} />
              {m.label && <text x={204 + (m.y - 18) * -0.11} y={m.y + 4} textAnchor="end">{L(m.label[0], m.label[1])}</text>}
            </g>
          ))}
          <path d={GLASS} className="hero-glass-edge" />
        </svg>
      </div>
      <figcaption>
        {L("Przykładowe prompty. Liczymy ok. 100 l wody na milion tokenów odpowiedzi modelu.", "Example prompts. We count about 100 l of water per million output tokens.")}{" "}
        <Link href="/methodology">{L("Jak liczymy?", "How?")}</Link>
      </figcaption>
    </figure>
  );
}
