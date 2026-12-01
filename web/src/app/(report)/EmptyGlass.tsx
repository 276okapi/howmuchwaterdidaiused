// Illustration for "No data yet": an empty glass, its future water line, and one drop falling in.
export default function EmptyGlass() {
  return (
    <svg className="empty-glass" viewBox="0 0 240 190" aria-hidden="true">
      <defs>
        <clipPath id="eg-clip"><path d="M84 52H156L147 164Q146 170 140 170H100Q94 170 93 164Z" /></clipPath>
        <linearGradient id="eg-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--water2, #6cc3ee)" />
          <stop offset="1" stopColor="var(--water, #1a86c4)" />
        </linearGradient>
      </defs>
      <circle cx="120" cy="108" r="86" className="eg-halo" />
      {/* shelf */}
      <path d="M52 171H188" className="eg-shelf" />
      {/* glass body, a little water at the bottom, the dashed line where it will reach */}
      <path d="M84 52H156L147 164Q146 170 140 170H100Q94 170 93 164Z" className="eg-glass" />
      <g clipPath="url(#eg-clip)">
        <path className="eg-water" d="M70 161q6-2 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0V180H70Z" fill="url(#eg-water)" />
        <ellipse className="eg-ripple" cx="120" cy="161" rx="6" ry="1.6" />
      </g>
      <path d="M90 92H150" className="eg-future" />
      <text x="158" y="95" className="eg-label">?</text>
      <path d="M84 52H156L147 164Q146 170 140 170H100Q94 170 93 164Z" className="eg-outline" />
      <path d="M92 62L97 150" className="eg-shine" />
      {/* the drop */}
      <path className="eg-drop" d="M120 14C120 14 111 26 111 32A9 9 0 0 0 129 32C129 26 120 14 120 14Z" fill="url(#eg-water)" />
    </svg>
  );
}
