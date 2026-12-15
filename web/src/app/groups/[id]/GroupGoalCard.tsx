"use client";
// The group's shared goal (fill a tank together) and who sees whose stats.
// Owner: sets / removes the goal, turns member-stats sharing on or off.
// Every member: can hide their own stats from the others.
import { useState } from "react";
import { pick, type Lang } from "@/lib/i18n";
import { useUnit } from "@/components/UnitProvider";
import { fmtWater, toLitres } from "@/lib/units.mjs";
import type { GroupDetail } from "@/lib/groups";
import type { WaterLevelInput } from "../../friends/VesselMini";

const litresOf = (l: WaterLevelInput) => Number(l.litry ?? l.l ?? 0);
const iconOf = (l: WaterLevelInput) => String(l.ikona ?? l.icon ?? "");

export default function GroupGoalCard({
  lang,
  g,
  levels,
  onChanged,
}: {
  lang: Lang;
  g: GroupDetail;
  levels: WaterLevelInput[] | null;
  onChanged: () => Promise<void>;
}) {
  const L = pick(lang);
  const unit = useUnit();
  const isOwner = g.role === "owner";
  const tanks = (levels ?? []).filter(l => litresOf(l) >= 1 && iconOf(l));
  const tankName = (icon: string | null) => {
    const t = tanks.find(l => iconOf(l) === icon);
    return t ? L(t.pl ?? icon ?? "", t.en ?? icon ?? "") : null;
  };

  const [editing, setEditing] = useState(false);
  const [tank, setTank] = useState<string>(tanks[0] ? iconOf(tanks[0]) : "custom");
  const [custom, setCustom] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(url: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(j?.error ?? L("Nie udało się zapisać.", "Could not save."));
        return false;
      }
      await onChanged();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    const level = tanks.find(l => iconOf(l) === tank);
    const litres = tank === "custom" ? toLitres(Number(custom.replace(",", ".")), unit) : level ? litresOf(level) : NaN;
    if (!Number.isFinite(litres) || litres <= 0) {
      setError(L("Podaj liczbę większą od zera.", "Enter a number above zero."));
      return;
    }
    const ok = await send(`/api/groups/${g.id}`, {
      goal: { litres, tank: tank === "custom" ? null : tank, deadline: deadline || null },
    });
    if (ok) setEditing(false);
  }

  const goal = g.goal;
  const pct = goal ? Math.min(100, (goal.progressLitres / goal.litres) * 100) : 0;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section className="card group-goal" aria-labelledby="goal-heading">
      <div className="friends-section-head">
        <h2 id="goal-heading">{L("Wspólny cel", "Shared goal")}</h2>
      </div>

      {goal ? (
        <div className="goal-progress">
          <p className="goal-title">
            {L("Napełnijcie razem", "Fill together")}: <b>{tankName(goal.tank) ?? fmtWater(goal.litres, lang, unit)}</b>
            {goal.tank && <span className="muted"> ({fmtWater(goal.litres, lang, unit)})</span>}
          </p>
          <div className="sea-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="muted goal-meta">
            {fmtWater(goal.progressLitres, lang, unit)} / {fmtWater(goal.litres, lang, unit)} · {pct.toFixed(pct < 10 ? 1 : 0)}%
            {goal.reachedAt
              ? ` · ${L("cel osiągnięty!", "goal reached!")}`
              : goal.deadline
                ? ` · ${L("termin", "deadline")} ${goal.deadline}`
                : ""}
          </p>
          <p className="muted goal-meta">
            {L(
              "Liczy się woda zużyta przez obecnych członków od ustawienia celu.",
              "Counts water used by current members since the goal was set.",
            )}
          </p>
        </div>
      ) : (
        <p className="muted">
          {isOwner
            ? L("Ustaw zbiornik, który grupa ma wspólnie napełnić.", "Pick a tank for the group to fill together.")
            : L("Właściciel grupy nie ustawił jeszcze celu.", "The group owner has not set a goal yet.")}
        </p>
      )}

      {isOwner && !editing && (
        <div className="goal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
            {goal ? L("Zmień cel", "Change goal") : L("Ustaw cel", "Set a goal")}
          </button>
          {goal && (
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => send(`/api/groups/${g.id}`, { goal: null })}>
              {L("Usuń cel", "Remove goal")}
            </button>
          )}
        </div>
      )}

      {isOwner && editing && (
        <form className="goal-form" onSubmit={saveGoal}>
          <label>
            <span>{L("Zbiornik", "Tank")}</span>
            <select value={tank} onChange={e => setTank(e.target.value)}>
              {tanks.map(l => (
                <option key={iconOf(l)} value={iconOf(l)}>
                  {L(l.pl ?? "", l.en ?? "")} ({fmtWater(litresOf(l), lang, unit)})
                </option>
              ))}
              <option value="custom">{L("Własna ilość", "Custom amount")}</option>
            </select>
          </label>
          {tank === "custom" && (
            <label>
              <span>{unit === "gal" ? L("Galony (US)", "US gallons") : L("Litry", "Litres")}</span>
              <input inputMode="decimal" value={custom} onChange={e => setCustom(e.target.value)} placeholder="1000" />
            </label>
          )}
          <label>
            <span>{L("Termin (opcjonalnie)", "Deadline (optional)")}</span>
            <input type="date" min={today} value={deadline} onChange={e => setDeadline(e.target.value)} />
          </label>
          <div className="goal-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {L("Zapisz cel", "Save goal")}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              {L("Anuluj", "Cancel")}
            </button>
          </div>
          {goal && (
            <p className="muted goal-meta">
              {L("Nowy cel liczy postęp od zera.", "A new goal starts counting from zero.")}
            </p>
          )}
        </form>
      )}

      <div className="goal-privacy">
        {isOwner ? (
          <label className="check-row">
            <input
              type="checkbox"
              checked={g.shareMemberStats}
              disabled={busy}
              onChange={e => send(`/api/groups/${g.id}`, { shareMemberStats: e.target.checked })}
            />
            <span>
              {L("Członkowie widzą swoje statystyki", "Members see each other's stats")}
              <small className="muted">
                {L(
                  "Wyłączone: każdy widzi tylko sumę grupy i własne liczby. Każdy członek może się wypisać.",
                  "Off: everyone sees only the group total and their own numbers. Each member can opt out.",
                )}
              </small>
            </span>
          </label>
        ) : (
          <p className="muted goal-meta">
            {g.shareMemberStats
              ? L("Właściciel udostępnia członkom statystyki poszczególnych osób.", "The owner shares each member's stats with the group.")
              : L("Właściciel nie udostępnia statystyk poszczególnych osób: widać tylko sumę grupy.", "The owner does not share individual stats: only the group total is visible.")}
          </p>
        )}
        <label className="check-row">
          <input
            type="checkbox"
            checked={g.myHideStats}
            disabled={busy}
            onChange={e => send(`/api/groups/${g.id}/members/me`, { hideStats: e.target.checked })}
          />
          <span>
            {L("Ukryj moje statystyki przed innymi", "Hide my stats from the others")}
            <small className="muted">
              {L("Twoja woda nadal liczy się do sumy i celu grupy.", "Your water still counts towards the group total and goal.")}
            </small>
          </span>
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
