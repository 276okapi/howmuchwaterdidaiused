// Ladder icon: a small drawing of the vessel with water inside. The water level shows the state:
// full when unlocked, the progress when in progress, empty when locked.
import { useId } from "react";
import type { VesselDef } from "./vessels";

export default function VesselIcon({ icon, fill, state }: { icon: VesselDef["icon"]; fill: number; state: "done" | "next" | "locked" }) {
  const clip = useId();
  const f = Math.max(0, Math.min(1, fill));
  const y = icon.bottom - f * (icon.bottom - icon.full);
  // the water surface as a small wave, so it reads as water and not as a bar
  const water = `M-2 ${y}q1.5 -.9 3 0t3 0t3 0t3 0t3 0t3 0t3 0t3 0t3 0V26H-2z`;
  return (
    <span className={`vicon ${state}`} aria-hidden>
      <svg viewBox="0 0 24 24" width="30" height="30">
        <defs>
          <clipPath id={clip}>
            <path d={icon.body} />
          </clipPath>
        </defs>
        <path d={icon.body} className="vicon-glass" />
        {f > 0 && <path d={water} className="vicon-water" clipPath={`url(#${clip})`} />}
        {f > 0 && f < 1 && <path d={`M-2 ${y}q1.5 -.9 3 0t3 0t3 0t3 0t3 0t3 0t3 0t3 0t3 0`} className="vicon-line" clipPath={`url(#${clip})`} />}
        <path d={icon.body} className="vicon-outline" />
        {icon.deco && <path d={icon.deco} className="vicon-deco" />}
      </svg>
      {state === "done" && (
        <span className="vicon-badge ok">
          <svg viewBox="0 0 12 12" width="10" height="10"><path d="M2.5 6.2 5 8.5l4.5-5" /></svg>
        </span>
      )}
      {state === "locked" && (
        <span className="vicon-badge lock">
          <svg viewBox="0 0 12 12" width="10" height="10"><rect x="2.5" y="5.5" width="7" height="5" rx="1" /><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" /></svg>
        </span>
      )}
    </span>
  );
}
