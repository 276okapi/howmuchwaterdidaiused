"use client";
// A rubber duck that swims in on the jug's water and rides the front wave: every frame it reads where the
// wave's surface is under it (from the wave's own SVG path, which is moving) and sits on it, tilted with
// the slope. Only the part above the waterline is drawn, so it looks half in the water. Drawn here, no image.
import { useEffect, useRef } from "react";

const VB_W = 1200; // the wave's viewBox (AuthShell): 0 0 1200 80
const VB_H = 80;

export default function Duck() {
  const box = useRef<HTMLDivElement>(null);
  const duck = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = box.current, inner = duck.current;
    const wave = document.querySelector<SVGSVGElement>(".auth-water .wave.front");
    const path = wave?.querySelector("path");
    if (!outer || !inner || !wave || !path) return;

    // surface height (viewBox units) for every x of the path, sampled once
    const surface = new Float32Array(VB_W + 1).fill(NaN);
    const len = path.getTotalLength();
    for (let l = 0; l <= len; l += 1.5) {
      const p = path.getPointAtLength(l);
      const x = Math.round(p.x);
      if (x >= 0 && x <= VB_W && p.y < 70 && !(surface[x] <= p.y)) surface[x] = p.y; // the top edge only
    }
    for (let x = 1; x <= VB_W; x++) if (Number.isNaN(surface[x])) surface[x] = surface[x - 1];
    const at = (u: number) => surface[Math.min(VB_W, Math.max(0, Math.round(u)))];

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const place = () => {
      const w = wave.getBoundingClientRect(); // includes the wave's sliding transform
      const o = outer.getBoundingClientRect();
      if (w.width > 0 && o.width > 0) {
        const cx = o.left + o.width / 2;
        const u = ((cx - w.left) / w.width) * VB_W;
        const k = w.height / VB_H;
        const y = w.top + at(u) * k;
        const slope = ((at(u + 12) - at(u - 12)) * k) / ((24 / VB_W) * w.width);
        const tilt = Math.max(-14, Math.min(14, (Math.atan(slope) * 180) / Math.PI));
        inner.style.transform = `translateY(${(y - o.bottom).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg)`;
        inner.style.opacity = "1";
      }
      if (!reduce) frame = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
    };
  }, []);

  return (
    <div className="auth-duck" ref={box} aria-hidden>
      <div className="auth-duck-in" ref={duck}>
        {/* the viewBox ends at the waterline (y 44): the rest of the duck is under water */}
        <svg viewBox="0 0 64 44" width="64" height="44">
          <path className="duck-body" d="M5 25c5 5 10 6 17 6h17c11-1 20 3 20 11 0 8-11 12-27 12C15 54 6 49 6 40c0-5-1-10-1-15z" />
          <path className="duck-wing" d="M20 38c4-5 14-6 20-2-2 6-10 9-17 7-2-1-3-3-3-5z" />
          <circle className="duck-body" cx="44" cy="19" r="12" />
          <path className="duck-beak" d="M54 18c4-1 8 0 9 2-1 3-5 4-9 3-1-2-1-3 0-5z" />
          <circle className="duck-eye" cx="47.5" cy="15.5" r="2.1" />
          <circle className="duck-glint" cx="48.2" cy="14.8" r=".7" />
        </svg>
      </div>
    </div>
  );
}
