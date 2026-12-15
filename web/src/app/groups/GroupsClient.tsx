"use client";
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pick, type Lang } from "@/lib/i18n";
import { useUnit } from "@/components/UnitProvider";
import { fmtWater } from "@/lib/units.mjs";
import type { GroupsOverview } from "@/lib/groups";
import { agentInfo } from "@/lib/agent-stats.mjs";
import VesselMini, { type WaterLevelInput } from "../friends/VesselMini";
import { fmtCount, fmtDurationLong, fmtHours, initialsOf } from "./format";

const NAME_MAX = 80;
const DESC_MAX = 240;

export default function GroupsClient({
  lang,
  initial,
  levels,
}: {
  lang: Lang;
  initial: GroupsOverview;
  levels: WaterLevelInput[] | null;
}) {
  const L = pick(lang);
  const unit = useUnit();
  const router = useRouter();
  const nameId = useId();
  const descId = useId();
  const [data, setData] = useState<GroupsOverview>(initial);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  async function refresh() {
    const tz = new Date().getTimezoneOffset();
    const res = await fetch(`/api/groups?tz=${encodeURIComponent(String(tz))}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    if (new Date().getTimezoneOffset() !== -60) refresh();
  }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) {
      setFormError(L("Podaj nazwę grupy.", "Enter a group name."));
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: n, description }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setFormError(body?.error || L("Nie udało się utworzyć grupy.", "Could not create the group."));
        return;
      }
      router.push(`/groups/${body.id}`);
    } catch {
      setFormError(L("Nie udało się utworzyć grupy.", "Could not create the group."));
    } finally {
      setBusy(false);
    }
  }

  async function onRespond(id: number, action: "accept" | "decline", groupName: string) {
    setBusyId(id);
    try {
      const res = await fetch("/api/groups/respond", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (res.ok) {
        setStatusMsg(
          action === "accept"
            ? L(`Dołączono do grupy ${groupName}.`, `Joined group ${groupName}.`)
            : L(`Odrzucono zaproszenie do ${groupName}.`, `Declined invitation to ${groupName}.`),
        );
        await refresh();
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="friends-page groups-page">
      <header className="page-head">
        <div>
          <h1>{L("Grupy", "Groups")}</h1>
          <p className="sub">
            {L(
              "Jeden wspólny wskaźnik dla wielu kont i urządzeń.",
              "One shared indicator for many accounts and devices.",
            )}
          </p>
        </div>
        {!creating && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            {L("Nowa grupa", "New group")}
          </button>
        )}
      </header>

      <div className="visually-hidden" role="status" aria-live="polite">
        {statusMsg}
      </div>

      <aside className="card groups-info">
        <span className="groups-info-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
        </span>
        <div>
          <b>{L("Do czego służą grupy?", "What are groups for?")}</b>
          <p>
            {L(
              "Grupa łączy zużycie wody z wielu kont w jeden wspólny wskaźnik. Przydaje się, gdy pracujesz na kilku komputerach (każdy może mieć własne konto, które dodajesz do jednej grupy) albo gdy zespół w firmie chce śledzić swoją pracę nad projektami w jednym miejscu.",
              "A group merges water usage from several accounts into one shared indicator. It's handy if you work on several computers (each can have its own account that you add to one group) or if a team at a company wants to follow its project work in one place.",
            )}
          </p>
          <p>
            {L(
              "Do grupy możesz zaprosić każdego po dokładnym adresie e-mail — nie musi być Twoim znajomym. Osoba dołącza dopiero po zaakceptowaniu zaproszenia.",
              "You can invite anyone by their exact e-mail — they don't have to be your friend. A person joins only after accepting the invitation.",
            )}
          </p>
        </div>
      </aside>

      {creating && (
        <form className="card groups-create" onSubmit={onCreate} noValidate>
          <h2>{L("Nowa grupa", "New group")}</h2>
          <label htmlFor={nameId}>{L("Nazwa", "Name")}</label>
          <input
            id={nameId}
            value={name}
            maxLength={NAME_MAX}
            autoFocus
            onChange={e => setName(e.target.value)}
            placeholder={L("np. Mój zespół", "e.g. My team")}
            aria-invalid={formError ? "true" : undefined}
          />
          <label htmlFor={descId}>
            {L("Opis", "Description")} <span className="muted">({L("opcjonalnie", "optional")})</span>
          </label>
          <textarea
            id={descId}
            value={description}
            maxLength={DESC_MAX}
            rows={2}
            onChange={e => setDescription(e.target.value)}
            placeholder={L("np. Moje trzy komputery", "e.g. My three computers")}
          />
          {formError && (
            <p className="error" role="alert">
              {formError}
            </p>
          )}
          <div className="groups-create-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? L("Tworzę…", "Creating…") : L("Utwórz grupę", "Create group")}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => {
                setCreating(false);
                setFormError(null);
              }}
            >
              {L("Anuluj", "Cancel")}
            </button>
          </div>
        </form>
      )}

      <div className="friends-layout">
        <section className="card friends-main friends-panel" aria-labelledby="groups-list-heading">
          <div className="friends-section-head">
            <h2 id="groups-list-heading">{L("Twoje grupy", "Your groups")}</h2>
            {data.groups.length > 0 && <span className="friends-count">{data.groups.length}</span>}
          </div>

          {data.groups.length === 0 ? (
            <div className="friends-empty">
              <div className="friends-empty-drop" aria-hidden="true">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <path d="M14 17.5h7M17.5 14v7" />
                </svg>
              </div>
              <p className="friends-empty-title">{L("Nie masz jeszcze żadnej grupy", "You have no groups yet")}</p>
              <p className="muted">
                {L(
                  "Utwórz nową grupę przyciskiem u góry albo zaakceptuj zaproszenie z panelu obok.",
                  "Create a new group with the button above, or accept an invitation from the panel on the side.",
                )}
              </p>
            </div>
          ) : (
            <div className="friends-grid">
              {data.groups.map(g => (
                <article key={g.id} className="friend-card group-card">
                  <div className="friend-card-top">
                    <div className="friend-identity">
                      <span className="friend-avatar" aria-hidden="true">
                        {initialsOf(g.name)}
                      </span>
                      <div className="group-card-title">
                        <h3 className="friend-name">
                          <Link href={`/groups/${g.id}`} className="group-card-link">
                            {g.name}
                          </Link>
                        </h3>
                        <span className="group-card-sub">
                          {L(`${g.memberCount} os.`, `${g.memberCount} ${g.memberCount === 1 ? "member" : "members"}`)}
                          {g.role === "owner" && <> · {L("właściciel", "owner")}</>}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="friend-today">
                    <div className="friend-stat-hero">
                      <span className="friend-stat-label">{L("Dziś zużyto", "Used today")}</span>
                      <strong className="friend-stat-val water">{fmtWater(g.todayLitres, lang, unit)}</strong>
                    </div>
                    <div className="friend-stat-hero">
                      <span className="friend-stat-label">{L("Prompty dziś", "Prompts today")}</span>
                      <strong className="friend-stat-val">{fmtCount(g.todayPrompts, lang)}</strong>
                    </div>
                  </div>

                  <div className="friend-overall">
                    <div className="friend-stat-box">
                      <span className="friend-stat-label">{L("Top score (dzień)", "Top score (day)")}</span>
                      <strong className="friend-stat-subval">{g.bestDayLitres > 0 ? fmtWater(g.bestDayLitres, lang, unit) : "–"}</strong>
                    </div>
                    <div className="friend-stat-box">
                      <span className="friend-stat-label">{L("W sumie", "Total")}</span>
                      <strong className="friend-stat-subval">{fmtWater(g.totalLitres, lang, unit)}</strong>
                    </div>
                    <div className="friend-stat-box" title={g.topAgent ? `${g.topAgent.pct}% (${fmtCount(g.topAgent.prompts, lang)})` : undefined}>
                      <span className="friend-stat-label">{L("Najczęstszy agent", "Top agent")}</span>
                      <strong className="friend-stat-subval">
                        {g.topAgent ? agentInfo(g.topAgent.src).label : "–"}
                      </strong>
                    </div>
                    <div className="friend-stat-box">
                      <span className="friend-stat-label">{L("Prompty łącznie", "Prompts total")}</span>
                      <strong className="friend-stat-subval">{fmtCount(g.totalPrompts, lang)}</strong>
                    </div>
                    <div className="friend-stat-box" title={fmtDurationLong(g.totalActiveSeconds, lang)}>
                      <span className="friend-stat-label">{L("Godziny łącznie", "Total hours")}</span>
                      <strong className="friend-stat-subval">{fmtHours(g.totalActiveSeconds, lang)}</strong>
                    </div>
                    <div className="friend-stat-box" title={fmtDurationLong(g.streakSeconds, lang)}>
                      <span className="friend-stat-label">{L("Pod rząd (maks.)", "Streak (max)")}</span>
                      <strong className="friend-stat-subval">{fmtHours(g.streakSeconds, lang)}</strong>
                    </div>
                  </div>

                  <VesselMini totalLitres={g.totalLitres} levels={levels} lang={lang} />
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="card friends-side invites-card" aria-labelledby="group-invites-heading">
          <div className="friends-section-head">
            <h2 id="group-invites-heading">{L("Zaproszenia do grup", "Group invitations")}</h2>
            {data.incoming.length > 0 && <span className="friends-count accent">{data.incoming.length}</span>}
          </div>
          {data.incoming.length === 0 ? (
            <p className="muted invites-empty">{L("Brak oczekujących zaproszeń.", "No pending invitations.")}</p>
          ) : (
            <ul className="invites-list">
              {data.incoming.map(inv => (
                <li key={inv.id} className="invite-item">
                  <div className="invite-person">
                    <span className="friend-avatar sm" aria-hidden="true">
                      {initialsOf(inv.groupName)}
                    </span>
                    <div className="invite-meta">
                      <b className="invite-name">{inv.groupName}</b>
                      <span className="invite-email">
                        {L(`od ${inv.invitedByName}`, `from ${inv.invitedByName}`)}
                      </span>
                    </div>
                  </div>
                  <div className="invite-actions">
                    <button
                      type="button"
                      className="friend-icon-btn accept"
                      disabled={busyId === inv.id}
                      title={L("Akceptuj", "Accept")}
                      aria-label={L(`Dołącz do grupy ${inv.groupName}`, `Join group ${inv.groupName}`)}
                      onClick={() => onRespond(inv.id, "accept", inv.groupName)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="friend-icon-btn decline"
                      disabled={busyId === inv.id}
                      title={L("Odrzuć", "Decline")}
                      aria-label={L(`Odrzuć zaproszenie do ${inv.groupName}`, `Decline invitation to ${inv.groupName}`)}
                      onClick={() => onRespond(inv.id, "decline", inv.groupName)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
