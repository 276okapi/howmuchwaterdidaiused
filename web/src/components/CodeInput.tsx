"use client";
// Six boxes for a one-time code: typing moves on, Backspace moves back, pasting fills them all.
import { useEffect, useRef } from "react";

export default function CodeInput({ value, onChange, onComplete, disabled, label, focusAfter = 0 }: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  disabled?: boolean;
  label: string;
  /** ms before the first box gets focus (after a slide-in), without scrolling anything */
  focusAfter?: number;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    const t = setTimeout(() => refs.current[0]?.focus({ preventScroll: true }), focusAfter);
    return () => clearTimeout(t);
  }, [focusAfter]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");

  function set(next: string, focus: number) {
    const v = next.replace(/\D/g, "").slice(0, 6);
    onChange(v);
    refs.current[Math.min(focus, 5)]?.focus();
    if (v.length === 6) onComplete?.(v);
  }

  return (
    <div className="code-input" role="group" aria-label={label}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={el => { refs.current[i] = el; }}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`${label} ${i + 1}/6`}
          maxLength={6}
          disabled={disabled}
          onFocus={e => e.currentTarget.select()}
          onChange={e => {
            const typed = e.currentTarget.value.replace(/\D/g, "");
            if (!typed) return;
            // a whole code typed or autofilled into one box
            if (typed.length > 1) return set(typed, typed.length);
            set((value.slice(0, i) + typed + value.slice(i + 1)).slice(0, 6), i + 1);
          }}
          onKeyDown={e => {
            if (e.key === "Backspace") {
              e.preventDefault();
              if (d) set(value.slice(0, i) + value.slice(i + 1), i);
              else if (i > 0) set(value.slice(0, i - 1) + value.slice(i), i - 1);
            } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            else if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
          }}
          onPaste={e => {
            e.preventDefault();
            const p = e.clipboardData.getData("text").replace(/\D/g, "");
            if (p) set(p, p.length);
          }}
        />
      ))}
    </div>
  );
}
