"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pick, type Lang } from "@/lib/i18n";
import { useUnit } from "@/components/UnitProvider";
import { fmtWater } from "@/lib/units.mjs";
import type { GroupDetail, GroupSearchResult } from "@/lib/groups";
import { agentInfo } from "@/lib/agent-stats.mjs";
import { AgentBadge } from "@/components/AgentBadge";
import VesselMini, { type WaterLevelInput } from "../../friends/VesselMini";
import GroupGoalCard from "./GroupGoalCard";
import { fmtCount, fmtDateTime, fmtDurationLong, fmtHours, initialsOf } from "../format";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function GroupDetailClient({
  lang,
  initial,
  levels,
}: {
  lang: Lang;
  initial: GroupDetail;
  levels: WaterLevelInput[] | null;
}) {
  const L = pick(lang);
  const unit = useUnit();
  const router = useRouter();
  const emailInputId = useId();
  const abortRef = useRef<AbortController | null>(null);

  const [g, setG] = useState<GroupDetail>(initial);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [result, setResult] = useState<GroupSearchResult | null>(null);
  const [busyId, setBusyId] = useState<string | number | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null); // "kick:<memberId>" | "leave" | "delete"
  const [statusMsg, setStatusMsg] = useState("");

  const isOwner = g.role === "owner";

  async function refresh() {
    const tz = new Date().getTimezoneOffset();
    const res = await fetch(`/api/groups/${g.id}?tz=${encodeURIComponent(String(tz))}`, { cache: "no-store" });
    if (res.ok) setG(await res.json());
  }

  useEffect(() => {
    if (new Date().getTimezoneOffset() !== -60) refresh();
  }, []);

  async function runSearch(email: string) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearchError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/groups/${g.id}/search?email=${encodeURIComponent(email)}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const body = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setSearchError(body?.error || L("Nie udało się wyszukać użytkownika.", "Could not search for user."));
        setResult(null);
      } else {
        setResult(body as GroupSearchResult);
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setSearchError(L("Nie udało się wyszukać użytkownika.", "Could not search for user."));
      }
    } finally {
      if (abortRef.current === controller) setSearching(false);
    }
  }

  // debounced live search, same as on the Friends page
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOwner || !trimmed || !EMAIL_RE.test(trimmed)) {
      abortRef.current?.abort();
      setSearching(false);
      setResult(null);
      return;
    }
    const timer = setTimeout(() => runSearch(trimmed), 450);
    return () => clearTimeout(timer);
  }, [query]);

  async function onInvite(userId: string, name: string) {
    setBusyId(userId);
    try {
      const res = await fetch(`/api/groups/${g.id}/invite`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setSearchError(body?.error || L("Nie udało się wysłać zaproszenia.", "Could not send the invitation."));
        return;
      }
      setResult(prev => (prev?.status === "found" ? { ...prev, membership: "pending" } : prev));
      setStatusMsg(L(`Wysłano zaproszenie do ${name}.`, `Invitation sent to ${name}.`));
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function onRemoveMember(memberId: number, name: string, pending: boolean) {
    setBusyId(memberId);
    try {
      const res = await fetch(`/api/groups/${g.id}/members/${memberId}`, { method: "DELETE" });
      if (res.ok) {
        setConfirm(null);
        setStatusMsg(
          pending
            ? L(`Anulowano zaproszenie dla ${name}.`, `Cancelled invitation for ${name}.`)
            : L(`Usunięto ${name} z grupy.`, `Removed ${name} from the group.`),
        );
        setResult(null);
        setQuery("");
        await refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function onLeave() {
    setBusyId("leave");
    try {
      const res = await fetch(`/api/groups/${g.id}/leave`, { method: "POST" });
      if (res.ok) {
        router.push("/groups");
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete() {
    setBusyId("delete");
    try {
      const res = await fetch(`/api/groups/${g.id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/groups");
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  function eventText(e: GroupDetail["events"][number]): string {
    const a = e.actorName;
    const t = e.targetName ?? "";
    switch (e.action) {
      case "created":
        return L(`${a} utworzył(a) grupę`, `${a} created the group`);
      case "invited":
        return L(`${a} zaprosił(a) ${t}`, `${a} invited ${t}`);
      case "accepted":
        return L(`${a} dołączył(a) do grupy`, `${a} joined the group`);
      case "declined":
        return L(`${a} odrzucił(a) zaproszenie`, `${a} declined the invitation`);
      case "cancelled":
        return L(`${a} anulował(a) zaproszenie dla ${t}`, `${a} cancelled the invitation for ${t}`);
      case "removed":
        return L(`${a} usunął(-ęła) z grupy ${t}`, `${a} removed ${t} from the group`);
      case "left":
        return L(`${a} opuścił(a) grupę`, `${a} left the group`);
      case "deleted":
        return L(`${a} usunął(-ęła) grupę`, `${a} deleted the group`);
      case "goal_set":
        return L(`${a} ustawił(a) cel grupy`, `${a} set the group goal`);
      case "goal_cleared":
        return L(`${a} usunął(-ęła) cel grupy`, `${a} removed the group goal`);
      case "goal_reached":
        return L("Grupa osiągnęła cel!", "The group reached its goal!");
      case "sharing_on":
        return L(`${a} udostępnił(a) statystyki członków`, `${a} turned on member stats sharing`);
      case "sharing_off":
        return L(`${a} wyłączył(a) udostępnianie statystyk członków`, `${a} turned off member stats sharing`);
      case "owner_transferred":
        return L(`${a} został(a) właścicielem grupy`, `${a} became the group owner`);
      default:
        return `${a}: ${e.action}`;
    }
  }

  return (
    <div className="friends-page groups-page group-detail">
      <header className="page-head">
        <div>
          <p className="group-back">
            <Link href="/groups">← {L("Wszystkie grupy", "All groups")}</Link>
          </p>
          <h1>{g.name}</h1>
          <p className="sub">
            {g.description ? `${g.description} · ` : ""}
            {L(
              `Utworzona przez ${g.createdByName}, ${fmtDateTime(g.createdAt, lang)}`,
              `Created by ${g.createdByName}, ${fmtDateTime(g.createdAt, lang)}`,
            )}
          </p>
        </div>
        <div className="group-head-actions">
          {confirm === "delete" ? (
            <span className="friend-remove-confirm">
              <button type="button" className="btn-mini danger" disabled={busyId === "delete"} onClick={onDelete}>
                {L("Usuń grupę", "Delete group")}
              </button>
              <button type="button" className="btn-mini" onClick={() => setConfirm(null)}>
                {L("Nie", "No")}
              </button>
            </span>
          ) : confirm === "leave" ? (
            <span className="friend-remove-confirm">
              <button type="button" className="btn-mini danger" disabled={busyId === "leave"} onClick={onLeave}>
                {L("Opuść grupę", "Leave group")}
              </button>
              <button type="button" className="btn-mini" onClick={() => setConfirm(null)}>
                {L("Nie", "No")}
              </button>
            </span>
          ) : isOwner ? (
            <button type="button" className="btn btn-danger" onClick={() => setConfirm("delete")}>
              {L("Usuń grupę", "Delete group")}
            </button>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirm("leave")}>
              {L("Opuść grupę", "Leave group")}
            </button>
          )}
        </div>
      </header>

      <div className="visually-hidden" role="status" aria-live="polite">
        {statusMsg}
      </div>

      {/* Group totals: the same stats as for a friend, only bigger */}
      <section className="card group-hero" aria-label={L("Statystyki grupy", "Group stats")}>
        <div className="group-hero-stats">
          <div className="friend-today group-today">
            <div className="friend-stat-hero">
              <span className="friend-stat-label">{L("Dziś zużyto", "Used today")}</span>
              <strong className="friend-stat-val water">{fmtWater(g.totals.todayLitres, lang, unit)}</strong>
            </div>
            <div className="friend-stat-hero">
              <span className="friend-stat-label">{L("Prompty dziś", "Prompts today")}</span>
              <strong className="friend-stat-val">{fmtCount(g.totals.todayPrompts, lang)}</strong>
            </div>
          </div>
          <div className="friend-overall">
            <div className="friend-stat-box">
              <span className="friend-stat-label">{L("Top score (dzień)", "Top score (day)")}</span>
              <strong className="friend-stat-subval">
                {g.totals.bestDayLitres > 0 ? fmtWater(g.totals.bestDayLitres, lang, unit) : "–"}
              </strong>
            </div>
            <div className="friend-stat-box">
              <span className="friend-stat-label">{L("W sumie", "Total")}</span>
              <strong className="friend-stat-subval">{fmtWater(g.totals.totalLitres, lang, unit)}</strong>
            </div>
            <div className="friend-stat-box">
              <span className="friend-stat-label">{L("Prompty łącznie", "Prompts in total")}</span>
              <strong className="friend-stat-subval">{fmtCount(g.totals.totalPrompts, lang)}</strong>
            </div>
            <div className="friend-stat-box" title={g.totals.topAgent ? `${g.totals.topAgent.pct}% (${fmtCount(g.totals.topAgent.prompts, lang)})` : undefined}>
              <span className="friend-stat-label">{L("Najczęstszy agent", "Top agent")}</span>
              <strong className="friend-stat-subval">
                {g.totals.topAgent ? agentInfo(g.totals.topAgent.src).label : "–"}
              </strong>
            </div>
            <div className="friend-stat-box" title={fmtDurationLong(g.totals.totalActiveSeconds, lang)}>
              <span className="friend-stat-label">{L("Godziny łącznie", "Total hours")}</span>
              <strong className="friend-stat-subval">{fmtHours(g.totals.totalActiveSeconds, lang)}</strong>
            </div>
            <div className="friend-stat-box" title={fmtDurationLong(g.totals.streakSeconds, lang)}>
              <span className="friend-stat-label">{L("Pod rząd (maks.)", "Streak (max)")}</span>
              <strong className="friend-stat-subval">{fmtHours(g.totals.streakSeconds, lang)}</strong>
            </div>
          </div>
          {g.totals.agentBreakdown.length > 0 && (
            <div className="group-agents-bar">
              <span className="agent-meta-label">{L("Użycie agentów (overall)", "Agent mix (overall)")}</span>
              <div className="agent-pill-list">
                {g.totals.agentBreakdown.map(a => (
                  <AgentBadge key={a.src} src={a.src} pct={a.pct} />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="group-hero-vessel friend-card">
          <VesselMini totalLitres={g.totals.totalLitres} levels={levels} lang={lang} large />
        </div>
      </section>

      <GroupGoalCard lang={lang} g={g} levels={levels} onChanged={refresh} />

      {isOwner && (
        <search>
          <div className="card friends-search-card">
            <label htmlFor={emailInputId} className="friends-search-label">
              {L("Dodaj osobę po dokładnym adresie e-mail", "Add a person by exact e-mail")}
            </label>
            <p className="muted group-search-hint">
              {L("Nie musi być Twoim znajomym.", "They don't need to be your friend.")}
            </p>
            <div className="friends-search-box">
              <svg className="friends-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                id={emailInputId}
                type="email"
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  if (searchError) setSearchError(null);
                }}
                placeholder="osoba@example.com"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              {searching ? <span className="friends-spinner" aria-label={L("Szukam…", "Searching…")} /> : null}
            </div>
            {searchError && (
              <p className="error friends-search-msg" role="alert">
                {searchError}
              </p>
            )}
            {result && (
              <div className="friends-search-result" role="status" aria-live="polite" style={{ marginTop: 12 }}>
                {result.status === "not_found" && (
                  <p className="muted">
                    {L("Nie znaleziono konta o dokładnie takim adresie e-mail.", "No account found with that exact e-mail address.")}
                  </p>
                )}
                {result.status === "self" && (
                  <p className="muted">{L("To Twój własny adres e-mail.", "That is your own e-mail address.")}</p>
                )}
                {result.status === "found" && (
                  <div className="found-person">
                    <div className="found-person-info">
                      <span className="friend-avatar" aria-hidden="true">
                        {initialsOf(result.user.name)}
                      </span>
                      <div>
                        <div className="found-name">{result.user.name}</div>
                        <div className="found-email">{result.user.email}</div>
                      </div>
                    </div>
                    <div className="found-actions">
                      {result.membership === "none" && (
                        <button
                          type="button"
                          className="friend-icon-btn invite"
                          disabled={busyId === result.user.id}
                          title={L("Wyślij zaproszenie", "Send invitation")}
                          aria-label={L(`Zaproś ${result.user.name} do grupy`, `Invite ${result.user.name} to the group`)}
                          onClick={() => onInvite(result.user.id, result.user.name)}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <line x1="19" y1="8" x2="19" y2="14" />
                            <line x1="22" y1="11" x2="16" y2="11" />
                          </svg>
                        </button>
                      )}
                      {result.membership === "pending" && (
                        <span className="friend-pill">{L("Zaproszenie wysłane", "Invitation sent")}</span>
                      )}
                      {result.membership === "accepted" && (
                        <span className="friend-pill ok">{L("Już w grupie", "Already in the group")}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </search>
      )}

      <div className="friends-layout">
        <section className="card friends-main friends-panel" aria-labelledby="members-heading">
          <div className="friends-section-head">
            <h2 id="members-heading">{L("Członkowie", "Members")}</h2>
            <span className="friends-count">{g.members.length}</span>
          </div>
          <ul className="group-members">
            {g.members.map(m => {
              const kickKey = `kick:${m.memberId}`;
              return (
                <li key={m.memberId} className="group-member">
                  <div className="group-member-head">
                    <div className="group-member-who">
                      <span className="friend-avatar sm" aria-hidden="true">
                        {initialsOf(m.name)}
                      </span>
                      <div className="invite-meta">
                        <b className="invite-name">
                          {m.name}
                          {m.isMe && <span className="group-tag"> {L("(Ty)", "(You)")}</span>}
                          {m.role === "owner" && <span className="group-tag owner">{L("właściciel", "owner")}</span>}
                        </b>
                        {m.email && <span className="invite-email">{m.email}</span>}
                      </div>
                    </div>
                    <div className="group-member-side">
                      <span
                        className="group-member-agent"
                        title={m.topAgent ? `${m.topAgent.pct}% (${fmtCount(m.topAgent.prompts, lang)})` : undefined}
                      >
                        {m.topAgent ? agentInfo(m.topAgent.src).label : "–"}
                      </span>
                      <div className="group-member-actions">
                        {isOwner && m.role !== "owner" && (
                          confirm === kickKey ? (
                            <span className="friend-remove-confirm">
                              <button
                                type="button"
                                className="btn-mini danger"
                                disabled={busyId === m.memberId}
                                onClick={() => onRemoveMember(m.memberId, m.name, false)}
                              >
                                {L("Wyrzuć", "Remove")}
                              </button>
                              <button type="button" className="btn-mini" onClick={() => setConfirm(null)}>
                                {L("Nie", "No")}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="friend-remove-btn"
                              title={L("Wyrzuć z grupy", "Remove from group")}
                              aria-label={L(`Wyrzuć ${m.name} z grupy`, `Remove ${m.name} from the group`)}
                              onClick={() => setConfirm(kickKey)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                <path d="M18 6 6 18M6 6l12 12" />
                              </svg>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                  {m.statsHidden ? (
                    <p className="muted group-member-hidden">
                      {g.shareMemberStats
                        ? L("Ta osoba ukryła swoje statystyki.", "This person hid their stats.")
                        : L("Statystyki ukryte: właściciel ich nie udostępnia.", "Stats hidden: the owner does not share them.")}
                    </p>
                  ) : (
                  <dl className="group-member-stats">
                    <div>
                      <dt>{L("Dziś", "Today")}</dt>
                      <dd className="water">{fmtWater(m.todayLitres, lang, unit)}</dd>
                    </div>
                    <div>
                      <dt>{L("Prompty dziś", "Prompts today")}</dt>
                      <dd>{fmtCount(m.todayPrompts, lang)}</dd>
                    </div>
                    <div>
                      <dt>{L("Top dzień", "Best day")}</dt>
                      <dd>{m.bestDayLitres > 0 ? fmtWater(m.bestDayLitres, lang, unit) : "–"}</dd>
                    </div>
                    <div>
                      <dt>{L("W sumie", "Total")}</dt>
                      <dd>{fmtWater(m.totalLitres, lang, unit)}</dd>
                    </div>
                    <div title={fmtDurationLong(m.totalActiveSeconds, lang)}>
                      <dt>{L("Łącznie", "Total time")}</dt>
                      <dd>{fmtHours(m.totalActiveSeconds, lang)}</dd>
                    </div>
                    <div title={fmtDurationLong(m.streakSeconds, lang)}>
                      <dt>{L("Pod rząd", "Streak")}</dt>
                      <dd>{fmtHours(m.streakSeconds, lang)}</dd>
                    </div>
                  </dl>
                  )}
                </li>
              );
            })}
            <li className="group-member group-total">
              <div className="group-member-head">
                <div className="group-member-who">
                  <span className="friend-avatar sm" aria-hidden="true">
                    Σ
                  </span>
                  <div className="invite-meta">
                    <b className="invite-name">{L("Razem", "Total")}</b>
                    <span className="invite-email">{L("cała grupa", "whole group")}</span>
                  </div>
                </div>
                <div className="group-member-side">
                  <span
                    className="group-member-agent"
                    title={g.totals.topAgent ? `${g.totals.topAgent.pct}% (${fmtCount(g.totals.topAgent.prompts, lang)})` : undefined}
                  >
                    {g.totals.topAgent ? agentInfo(g.totals.topAgent.src).label : "–"}
                  </span>
                  <div className="group-member-actions" />
                </div>
              </div>
              <dl className="group-member-stats">
                <div>
                  <dt>{L("Dziś", "Today")}</dt>
                  <dd className="water">{fmtWater(g.totals.todayLitres, lang, unit)}</dd>
                </div>
                <div>
                  <dt>{L("Prompty dziś", "Prompts today")}</dt>
                  <dd>{fmtCount(g.totals.todayPrompts, lang)}</dd>
                </div>
                <div>
                  <dt>{L("Top dzień", "Best day")}</dt>
                  <dd>{g.totals.bestDayLitres > 0 ? fmtWater(g.totals.bestDayLitres, lang, unit) : "–"}</dd>
                </div>
                <div>
                  <dt>{L("W sumie", "Total")}</dt>
                  <dd>{fmtWater(g.totals.totalLitres, lang, unit)}</dd>
                </div>
                <div title={fmtDurationLong(g.totals.totalActiveSeconds, lang)}>
                  <dt>{L("Łącznie", "Total time")}</dt>
                  <dd>{fmtHours(g.totals.totalActiveSeconds, lang)}</dd>
                </div>
                <div title={fmtDurationLong(g.totals.streakSeconds, lang)}>
                  <dt>{L("Pod rząd", "Streak")}</dt>
                  <dd>{fmtHours(g.totals.streakSeconds, lang)}</dd>
                </div>
              </dl>
            </li>
          </ul>
        </section>

        <div className="friends-side group-side">
          {isOwner && (
            <aside className="card invites-card" aria-labelledby="pending-heading">
              <div className="friends-section-head">
                <h2 id="pending-heading">{L("Oczekujące zaproszenia", "Pending invitations")}</h2>
                {g.pending.length > 0 && <span className="friends-count accent">{g.pending.length}</span>}
              </div>
              {g.pending.length === 0 ? (
                <p className="muted invites-empty">{L("Brak oczekujących zaproszeń.", "No pending invitations.")}</p>
              ) : (
                <ul className="invites-list">
                  {g.pending.map(p => (
                    <li key={p.memberId} className="invite-item">
                      <div className="invite-person">
                        <span className="friend-avatar sm" aria-hidden="true">
                          {initialsOf(p.name)}
                        </span>
                        <div className="invite-meta">
                          <b className="invite-name">{p.name}</b>
                          <span className="invite-email">{p.email}</span>
                        </div>
                      </div>
                      <div className="invite-actions">
                        <button
                          type="button"
                          className="friend-icon-btn decline"
                          disabled={busyId === p.memberId}
                          title={L("Anuluj zaproszenie", "Cancel invitation")}
                          aria-label={L(`Anuluj zaproszenie dla ${p.name}`, `Cancel invitation for ${p.name}`)}
                          onClick={() => onRemoveMember(p.memberId, p.name, true)}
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
          )}

          <aside className="card invites-card" aria-labelledby="history-heading">
            <div className="friends-section-head">
              <h2 id="history-heading">{L("Historia", "History")}</h2>
            </div>
            <ul className="group-history">
              {g.events.map(e => (
                <li key={e.id}>
                  <span>{eventText(e)}</span>
                  <time dateTime={e.createdAt}>{fmtDateTime(e.createdAt, lang)}</time>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
