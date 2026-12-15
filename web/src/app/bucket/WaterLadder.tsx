"use client";
// /bucket: the ladder of containers on the side and the selected one in 3D.
// A container unlocks when the water of the whole history would fill it; the first locked one is
// "in progress" and can be shown too (filled with the history so far); the rest stay locked.
// The ladder goes from a glass through an Olympic pool to the seas and oceans, by volume.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { localeOf, pick, type Lang } from "@/lib/i18n";
import { useUnit } from "@/components/UnitProvider";
import { fmtVolume } from "@/lib/units.mjs";
import VesselScene from "./VesselScene";
import VesselIcon from "./VesselIcon";
import { GROUPS, VESSELS, type VesselDef } from "./vessels";

const SEEN_KEY = "cwLadderSeen";

type State = "done" | "next" | "locked";

export default function WaterLadder({ lang, today, total, children }: { lang: Lang; today: number; total: number; children?: React.ReactNode }) {
  const L = pick(lang);
  const unit = useUnit();
  const locale = localeOf(lang);
  const name = (v: VesselDef) => L(v.pl, v.en);
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 });
  /** a volume in the user's unit, or km³ / mi³ for seas and oceans */
  const vol = (l: number) => fmtVolume(l, lang, unit);
  /** how many vessels: "2,92", or "1/40 bln" when it is a tiny part of one */
  const share = (r: number) =>
    r >= 0.01 || r === 0
      ? fmt(r)
      : `1/${(1 / r).toLocaleString(locale, { notation: "compact", maximumFractionDigits: 1 })}`;

  const states = useMemo(() => {
    let next = false;
    return VESSELS.map((v): State => {
      if (total >= v.litres) return "done";
      if (!next) {
        next = true;
        return "next";
      }
      return "locked";
    });
  }, [total]);
  const unlocked = states.filter(s => s === "done").length;
  const nextIdx = states.indexOf("next");
  const next = nextIdx >= 0 ? VESSELS[nextIdx] : null;
  const nextFrac = next ? total / next.litres : 1;
  const firstPick = nextIdx >= 0 ? nextIdx : VESSELS.length - 1;

  // which real value fills the vessel: the history for the one in progress, today for unlocked ones
  type Source = "today" | "total";
  const defaultSource = (i: number): Source => (states[i] === "next" || today <= 0 ? "total" : "today");

  const [sel, setSel] = useState(firstPick);
  const [source, setSource] = useState<Source>(() => defaultSource(firstPick));
  const [stirTick, setStirTick] = useState(0);
  // vessels unlocked since the last visit get a "new" tag (remembered in this browser only)
  const [seen, setSeen] = useState(unlocked);
  const seenRead = useRef(false);
  useEffect(() => {
    // once per page: a second run (React Strict Mode) would read the value written by the first
    if (seenRead.current) return;
    seenRead.current = true;
    try {
      const prev = Number(localStorage.getItem(SEEN_KEY));
      if (Number.isFinite(prev) && localStorage.getItem(SEEN_KEY) !== null) setSeen(Math.min(prev, unlocked));
      localStorage.setItem(SEEN_KEY, String(unlocked));
    } catch {
      /* storage blocked: no "new" tags */
    }
  }, [unlocked]);

  // the water on the rails reaches the rung in progress, as far as it is filled; measured, because
  // rungs differ in height (compact ones, group labels)
  const railsRef = useRef<HTMLOListElement>(null);
  const nextRef = useRef<HTMLLIElement>(null);
  const [climb, setClimb] = useState<string>("0px");
  useLayoutEffect(() => {
    const ol = railsRef.current;
    if (!ol) return;
    const measure = () => {
      const li = nextRef.current;
      if (!li) return setClimb("100%");
      const o = ol.getBoundingClientRect(), r = li.getBoundingClientRect();
      setClimb(`${Math.max(0, o.bottom - (r.bottom - r.height * Math.min(1, nextFrac)))}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ol);
    return () => ro.disconnect();
  }, [nextFrac]);

  // the ladder scrolls inside its card: start with the rung in progress a third of the way up from
  // the bottom, so what you are filling now and a bit of what comes next are both in view
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const ol = railsRef.current;
    if (!box || !ol) return;
    const place = () => {
      const li = nextRef.current;
      if (!li) {
        box.scrollTop = 0; // everything unlocked: the biggest is on top
        return;
      }
      const b = box.getBoundingClientRect(), r = li.getBoundingClientRect();
      const mid = r.top - b.top + box.scrollTop + r.height / 2; // middle of the rung inside the list
      box.scrollTop = Math.max(0, mid - box.clientHeight * (2 / 3));
    };
    place();
    // keep it there while the layout settles (fonts, a resized window), until the user scrolls
    const ro = new ResizeObserver(place);
    ro.observe(box);
    ro.observe(ol);
    const stop = () => ro.disconnect();
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    events.forEach(e => box.addEventListener(e, stop, { once: true, passive: true }));
    return () => {
      ro.disconnect();
      events.forEach(e => box.removeEventListener(e, stop));
    };
  }, [nextIdx]);

  const v = VESSELS[sel];
  function choose(i: number) {
    setSel(i);
    setSource(defaultSource(i));
  }
  const value = source === "today" ? today : total; // the real amount of water
  const litres = Math.min(v.litres, value); // what the vessel can hold
  const pct = (100 * value) / v.litres;
  const pctText = pct >= 100 ? L(`przelewa się ${fmt(pct / 100)}×`, `overflows ${fmt(pct / 100)}×`) : pct > 0 && pct < 0.01 ? "<0,01%" : `${fmt(pct)}%`;

  // top-down: the biggest first, a label above every group
  const rows = VESSELS.map((x, i) => ({ x, i })).reverse();

  return (
    <div className="vessel-layout">
      <aside className="card ladder" aria-label={L("Drabina zbiorników", "Ladder of containers")}>
        <header className="ladder-head">
          <div className="ladder-title">
            <h2>{L("Drabina", "Ladder")}</h2>
            <p className="muted">
              {L("Zbiornik odblokowuje się, gdy woda z całej Twojej historii by go napełniła.", "A container unlocks when the water of your whole history would fill it.")}
            </p>
          </div>
          <div className="ladder-score" title={L("odblokowane", "unlocked")}>
            <b>{unlocked}</b>
            <span>/{VESSELS.length}</span>
          </div>
        </header>

        {next && (
          <button className="ladder-next" onClick={() => choose(nextIdx)}>
            <span>
              {L("Następny", "Next")}: <b>{name(next)}</b>
            </span>
            <span className="ladder-pct">{Math.floor(nextFrac * 100)}%</span>
            <span className="meter" aria-hidden><span style={{ width: `${Math.max(2, nextFrac * 100)}%` }} /></span>
            <span className="muted ladder-togo">
              {L("brakuje", "to go")} {vol(next.litres - total)}
            </span>
          </button>
        )}

        {/* the rails fill with water from the bottom up to where you are */}
        <div className="rungs-scroll" ref={scrollRef}>
          <ol className="rungs" ref={railsRef} style={{ "--climb": climb } as React.CSSProperties}>
            {rows.map(({ x, i }, k) => {
              const st = states[i];
              const isNew = st === "done" && i >= seen;
              const fill = st === "done" ? 1 : st === "next" ? total / x.litres : 0;
              // locked ones far above you take a single line
              const compact = st === "locked" && i > nextIdx + 1;
              const group = k === 0 || rows[k - 1].x.group !== x.group ? GROUPS.find(g => g.id === x.group) : null;
              return [
                group && (
                  <li key={`g-${group.id}`} className="rung-group" aria-hidden>
                    <span>{L(group.pl, group.en)}</span>
                  </li>
                ),
                <li key={x.id} className={`rung ${st}${compact ? " compact" : ""}`} ref={st === "next" ? nextRef : undefined}>
                  <button disabled={st === "locked"} aria-pressed={i === sel} onClick={() => choose(i)}>
                    <VesselIcon icon={x.icon} fill={fill} state={st} />
                    <span className="rung-body">
                      <span className="rung-top">
                        <span className="rung-name">{name(x)}</span>
                        <span className="rung-cap">{vol(x.litres)}</span>
                      </span>
                      {!compact && <span className="rung-note">{L(x.notePl, x.noteEn)}</span>}
                      {st === "done" && (
                        <span className="rung-status">
                          <span className="chip ok">{fmt(Math.floor(total / x.litres))}×</span>
                          {L("napełniony", "filled")}
                        </span>
                      )}
                      {st === "next" && (
                        <span className="rung-status">
                          <span className="meter" aria-hidden><span style={{ width: `${Math.max(3, fill * 100)}%` }} /></span>
                          <span className="rung-of">{vol(total)} / {vol(x.litres)}</span>
                        </span>
                      )}
                      {st === "locked" && !compact && (
                        <span className="rung-status">{L("brakuje", "to go")} {vol(x.litres - total)}</span>
                      )}
                    </span>
                    {isNew && <em className="rung-new">{L("nowe", "new")}</em>}
                  </button>
                </li>,
              ];
            })}
          </ol>
        </div>
      </aside>

      <div className="vessel-main">
        <section className="card bucket-card">
          <VesselScene vesselId={v.id} litres={litres} stirTick={stirTick} label={L(`${v.pl} z wodą`, `${v.en} with water`)}
            failText={L("Ta przeglądarka nie obsługuje WebGL, więc zbiornika nie da się pokazać.", "This browser does not support WebGL, so the container cannot be shown.")}>
            <div className="bucket-badge" aria-live="polite">
              {name(v)}: <b>{vol(litres)}</b> / {vol(v.litres)}
              {states[sel] === "next" && <span className="badge-next">{L("w trakcie", "in progress")}</span>}
            </div>
          </VesselScene>
          <div className="bucket-controls">
            {/* not a slider: it shows the real amount, chosen only by its source */}
            <div className="bucket-gauge">
              <div className="gauge-head">
                <span>{L("Ilość wody", "Amount of water")}</span>
                <span className="gauge-value">
                  <b>{vol(value)}</b> / {vol(v.litres)} · {pctText}
                </span>
              </div>
              <div
                className={pct >= 100 ? "gauge over" : "gauge"} role="meter" aria-label={L("Ilość wody", "Amount of water")}
                aria-valuemin={0} aria-valuemax={v.litres} aria-valuenow={litres} aria-valuetext={vol(value)}
              >
                <span style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
            <div className="bucket-actions">
              <div className="seg" role="radiogroup" aria-label={L("Źródło", "Source")}>
                <button role="radio" aria-checked={source === "today"} onClick={() => setSource("today")} disabled={today <= 0}>
                  {L("Dzisiaj", "Today")}
                </button>
                <button role="radio" aria-checked={source === "total"} onClick={() => setSource("total")}>
                  {L("Cała historia", "Whole history")}
                </button>
              </div>
              <button className="btn btn-ghost" onClick={() => setStirTick(t => t + 1)}>{L("Zamieszaj", "Stir")}</button>
            </div>
            <p className="muted bucket-note">
              {today > 0 && (
                <>
                  {L("Dzisiaj", "Today")}: <b>{vol(today)}</b> = {share(today / v.litres)} × {name(v).toLowerCase()}.{" "}
                </>
              )}
              {total > 0 && (
                <>
                  {L("Cała historia", "Whole history")}: <b>{vol(total)}</b> = {share(total / v.litres)} × {name(v).toLowerCase()}.{" "}
                </>
              )}
              {L("Przeciągnij, żeby obrócić, kółkiem przybliż, kliknij wodę, żeby puścić falę.", "Drag to turn, scroll to zoom, click the water to make a ripple.")}
            </p>
          </div>
        </section>
        {children}
      </div>
    </div>
  );
}
