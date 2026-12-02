"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { localeOf, pick, type Lang } from "@/lib/i18n";
import type { FriendsOverview, SearchResult } from "@/lib/friends";
import { AgentBadge } from "@/components/AgentBadge";
import VesselMini, { type WaterLevelInput } from "./VesselMini";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fmtLitres(l: number, lang: Lang): string {
  const loc = localeOf(lang);
  if (l > 0 && l < 0.01) return lang === "en" ? "< 0.01 l" : "< 0,01 l";
  if (l >= 100) return `${Math.round(l).toLocaleString(loc)} l`;
  return `${l.toLocaleString(loc, { maximumFractionDigits: l >= 10 ? 1 : 2 })} l`;
}

function fmtCount(n: number, lang: Lang): string {
  return Math.round(n).toLocaleString(localeOf(lang));
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.trim().slice(0, 2) || "?").toUpperCase();
}

export default function FriendsClient({
  lang,
  initial,
  levels,
}: {
  lang: Lang;
  initial: FriendsOverview;
  levels: WaterLevelInput[] | null;
}) {
  const L = pick(lang);
  const router = useRouter();
  const emailInputId = useId();
  const errorId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [data, setData] = useState<FriendsOverview>(initial);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [busyId, setBusyId] = useState<string | number | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");

  async function refreshOverview() {
    const tz = new Date().getTimezoneOffset();
    const res = await fetch(`/api/friends?tz=${encodeURIComponent(String(tz))}`, { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
  }

  useEffect(() => {
    if (new Date().getTimezoneOffset() !== -60) {
      refreshOverview();
    }
  }, []);

  async function runSearch(trimmed: string) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearchError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/friends/search?email=${encodeURIComponent(trimmed)}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const body = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setSearchError(body?.error || L("Nie udało się wyszukać użytkownika.", "Could not search for user."));
        setSearchResult(null);
      } else {
        setSearchResult(body as SearchResult);
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setSearchError(L("Nie udało się wyszukać użytkownika.", "Could not search for user."));
      }
    } finally {
      if (abortRef.current === controller) {
        setSearching(false);
      }
    }
  }

  // Live debounced search while typing (450 ms pause after typing a complete e-mail)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) {
      abortRef.current?.abort();
      setSearching(false);
      setSearchResult(null);
      return;
    }

    const timer = setTimeout(() => {
      runSearch(trimmed);
    }, 450);

    return () => {
      clearTimeout(timer);
    };
  }, [query]);

  async function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) {
      setSearchError(L("Podaj pełny adres e-mail znajomego (np. jan@example.com).", "Enter your friend's full e-mail address (e.g. jane@example.com)."));
      setSearchResult(null);
      searchInputRef.current?.focus();
      return;
    }
    await runSearch(trimmed);
  }

  async function onInvite(userId: string, name: string) {
    setBusyId(userId);
    try {
      const res = await fetch("/api/friends/invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.relation) {
        setSearchResult(prev => (prev?.status === "found" ? { ...prev, relation: body.relation } : prev));
        setStatusMsg(
          body.relation.status === "accepted"
            ? L(`Dodano ${name} do znajomych.`, `Added ${name} to friends.`)
            : L(`Wysłano zaproszenie do ${name}.`, `Invitation sent to ${name}.`),
        );
        await refreshOverview();
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function onRespond(id: number, action: "accept" | "decline", name: string) {
    setBusyId(id);
    try {
      const res = await fetch("/api/friends/respond", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (res.ok) {
        setStatusMsg(
          action === "accept"
            ? L(`Zaakceptowano zaproszenie od ${name}.`, `Accepted invitation from ${name}.`)
            : L(`Odrzucono zaproszenie od ${name}.`, `Declined invitation from ${name}.`),
        );
        if (searchResult?.status === "found" && searchResult.relation.friendshipId === id) {
          setSearchResult({
            ...searchResult,
            relation: action === "accept" ? { friendshipId: id, status: "accepted" } : { friendshipId: null, status: "none" },
          });
        }
        await refreshOverview();
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function onRemove(id: number, name: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/friends/${id}`, { method: "DELETE" });
      if (res.ok) {
        setConfirmRemoveId(null);
        setStatusMsg(L(`Usunięto ${name}.`, `Removed ${name}.`));
        if (searchResult?.status === "found" && searchResult.relation.friendshipId === id) {
          setSearchResult({ ...searchResult, relation: { friendshipId: null, status: "none" } });
        }
        await refreshOverview();
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="friends-page">
      <header className="page-head">
        <div>
          <h1>{L("Znajomi", "Friends")}</h1>
          <p className="sub">
            {L(
              "Porównuj dzisiejsze zużycie wody, prompty i rekordy ze znajomymi.",
              "Compare today's water usage, prompts, and top scores with friends.",
            )}
          </p>
        </div>
      </header>

      <div className="visually-hidden" role="status" aria-live="polite">
        {statusMsg}
      </div>

      {/* Live debounced 1-to-1 exact e-mail search */}
      <search>
        <form className="card friends-search-card" onSubmit={onSearchSubmit} noValidate aria-label={L("Szukaj znajomego po adresie e-mail", "Search friend by e-mail")}>
          <label htmlFor={emailInputId} className="friends-search-label">
            {L("Dodaj znajomego po dokładnym adresie e-mail", "Add a friend by exact e-mail")}
          </label>
          <div className="friends-search-box">
            <svg className="friends-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              ref={searchInputRef}
              id={emailInputId}
              name="email"
              type="email"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                if (searchError) setSearchError(null);
              }}
              placeholder="znajomy@example.com"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              aria-invalid={searchError ? "true" : undefined}
              aria-describedby={searchError ? errorId : undefined}
              required
            />
            {searching ? (
              <span className="friends-spinner" aria-label={L("Szukam…", "Searching…")} />
            ) : query ? (
              <button
                type="button"
                className="friends-clear-btn"
                aria-label={L("Wyczyść wyszukiwanie", "Clear search")}
                onClick={() => {
                  setQuery("");
                  setSearchError(null);
                  setSearchResult(null);
                  searchInputRef.current?.focus();
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            ) : null}
          </div>
          {searchError && (
            <p id={errorId} className="error friends-search-msg" role="alert">
              {searchError}
            </p>
          )}

          <div className={searchResult ? "friends-search-reveal open" : "friends-search-reveal"} inert={!searchResult}>
            <div className="friends-search-reveal-inner">
              {searchResult && (
                <div className="friends-search-result" role="status" aria-live="polite">
                  {searchResult.status === "not_found" && (
                    <p className="muted">
                      {L("Nie znaleziono konta o dokładnie takim adresie e-mail.", "No account found with that exact e-mail address.")}
                    </p>
                  )}
                  {searchResult.status === "self" && (
                    <p className="muted">
                      {L("To Twój własny adres e-mail.", "That is your own e-mail address.")}
                    </p>
                  )}
                  {searchResult.status === "found" && (
                    <div className="found-person">
                      <div className="found-person-info">
                        <span className="friend-avatar" aria-hidden="true">
                          {initialsOf(searchResult.user.name)}
                        </span>
                        <div>
                          <div className="found-name">{searchResult.user.name}</div>
                          <div className="found-email">{searchResult.user.email}</div>
                        </div>
                      </div>
                      <div className="found-actions">
                        {searchResult.relation.status === "none" && (
                          <button
                            type="button"
                            className="friend-icon-btn invite"
                            disabled={busyId === searchResult.user.id}
                            title={L("Wyślij zaproszenie", "Send invitation")}
                            aria-label={L(`Wyślij zaproszenie do ${searchResult.user.name}`, `Send invitation to ${searchResult.user.name}`)}
                            onClick={() => onInvite(searchResult.user.id, searchResult.user.name)}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                              <circle cx="9" cy="7" r="4" />
                              <line x1="19" y1="8" x2="19" y2="14" />
                              <line x1="22" y1="11" x2="16" y2="11" />
                            </svg>
                          </button>
                        )}
                        {searchResult.relation.status === "pending_outgoing" && (
                          <>
                            <span className="friend-pill">{L("Zaproszenie wysłane", "Invitation sent")}</span>
                            {searchResult.relation.friendshipId && (
                              <button
                                type="button"
                                className="friend-icon-btn decline"
                                disabled={busyId === searchResult.relation.friendshipId}
                                title={L("Anuluj zaproszenie", "Cancel invitation")}
                                aria-label={L(`Anuluj zaproszenie do ${searchResult.user.name}`, `Cancel invitation to ${searchResult.user.name}`)}
                                onClick={() => onRemove(searchResult.relation.friendshipId!, searchResult.user.name)}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                                  <path d="M18 6 6 18M6 6l12 12" />
                                </svg>
                              </button>
                            )}
                          </>
                        )}
                        {searchResult.relation.status === "pending_incoming" && searchResult.relation.friendshipId && (
                          <>
                            <span className="friend-pill">{L("Zaprosił(a) Cię", "Invited you")}</span>
                            <button
                              type="button"
                              className="friend-icon-btn accept"
                              disabled={busyId === searchResult.relation.friendshipId}
                              title={L("Akceptuj", "Accept")}
                              aria-label={L(`Akceptuj zaproszenie od ${searchResult.user.name}`, `Accept invitation from ${searchResult.user.name}`)}
                              onClick={() => onRespond(searchResult.relation.friendshipId!, "accept", searchResult.user.name)}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              className="friend-icon-btn decline"
                              disabled={busyId === searchResult.relation.friendshipId}
                              title={L("Odrzuć", "Decline")}
                              aria-label={L(`Odrzuć zaproszenie od ${searchResult.user.name}`, `Decline invitation from ${searchResult.user.name}`)}
                              onClick={() => onRespond(searchResult.relation.friendshipId!, "decline", searchResult.user.name)}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                                <path d="M18 6 6 18M6 6l12 12" />
                              </svg>
                            </button>
                          </>
                        )}
                        {searchResult.relation.status === "accepted" && (
                          <span className="friend-pill ok">{L("Już w znajomych", "Already friends")}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </form>
      </search>

      {/* Main layout: unified Friends card on left + unified Invitations card on right */}
      <div className="friends-layout">
        <section className="card friends-main friends-panel" aria-labelledby="friends-list-heading">
          <div className="friends-section-head">
            <h2 id="friends-list-heading">{L("Twoi znajomi", "Your friends")}</h2>
            {data.friends.length > 0 && <span className="friends-count">{data.friends.length}</span>}
          </div>

          {data.friends.length === 0 ? (
            <div className="friends-empty">
              <div className="friends-empty-drop" aria-hidden="true">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <p className="friends-empty-title">{L("Jeszcze nikogo tu nie ma", "Nobody here yet")}</p>
              <p className="muted">
                {L(
                  "Wpisz dokładny adres e-mail znajomego u góry albo zaakceptuj zaproszenie z panelu obok.",
                  "Type a friend's exact e-mail above, or accept an invitation from the panel on the side.",
                )}
              </p>
            </div>
          ) : (
            <div className="friends-grid">
              {data.friends.map(friend => {
                const confirming = confirmRemoveId === friend.friendshipId;
                return (
                  <article key={friend.friendshipId} className="friend-card">
                    <div className="friend-card-top">
                      <div className="friend-identity">
                        <span className="friend-avatar" aria-hidden="true">
                          {initialsOf(friend.name)}
                        </span>
                        <h3 className="friend-name">{friend.name}</h3>
                      </div>

                      <div className="friend-card-top-right">
                        {confirming ? (
                          <div className="friend-remove-confirm">
                            <button
                              type="button"
                              className="btn-mini danger"
                              disabled={busyId === friend.friendshipId}
                              aria-label={L(`Potwierdź usunięcie ${friend.name}`, `Confirm removing ${friend.name}`)}
                              onClick={() => onRemove(friend.friendshipId, friend.name)}
                            >
                              {L("Usuń", "Remove")}
                            </button>
                            <button
                              type="button"
                              className="btn-mini"
                              aria-label={L(`Anuluj usuwanie ${friend.name}`, `Cancel removing ${friend.name}`)}
                              onClick={() => setConfirmRemoveId(null)}
                            >
                              {L("Nie", "No")}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="friend-remove-btn"
                            aria-label={L(`Usuń ${friend.name} ze znajomych`, `Remove ${friend.name} from friends`)}
                            onClick={() => setConfirmRemoveId(friend.friendshipId)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                              <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="friend-today">
                      <div className="friend-stat-hero">
                        <span className="friend-stat-label">{L("Dziś zużyto", "Used today")}</span>
                        <strong className="friend-stat-val water">{fmtLitres(friend.todayLitres, lang)}</strong>
                      </div>
                      <div className="friend-stat-hero">
                        <span className="friend-stat-label">{L("Prompty dziś", "Prompts today")}</span>
                        <strong className="friend-stat-val">{fmtCount(friend.todayPrompts, lang)}</strong>
                      </div>
                    </div>

                    <div className="friend-overall">
                      <div className="friend-stat-box">
                        <span className="friend-stat-label">{L("Top score (dzień)", "Top score (day)")}</span>
                        <strong className="friend-stat-subval">
                          {friend.bestDayLitres > 0 ? fmtLitres(friend.bestDayLitres, lang) : "–"}
                        </strong>
                      </div>
                      <div className="friend-stat-box">
                        <span className="friend-stat-label">{L("W sumie", "Total")}</span>
                        <strong className="friend-stat-subval">{fmtLitres(friend.totalLitres, lang)}</strong>
                      </div>
                    </div>

                    {(friend.todayTopAgent || friend.agentBreakdown.length > 0) && (
                      <div className="agent-card-meta">
                        {friend.todayTopAgent && (
                          <div className="agent-meta-row">
                            <span className="agent-meta-label">{L("Dziś najczęściej", "Top today")}</span>
                            <AgentBadge
                              src={friend.todayTopAgent.src}
                              pct={friend.todayTopAgent.pct}
                              prompts={friend.todayTopAgent.prompts}
                              short
                            />
                          </div>
                        )}
                        {friend.agentBreakdown.length > 0 && (
                          <div className="agent-meta-row">
                            <span className="agent-meta-label">{L("Agenci (overall)", "Agents (overall)")}</span>
                            <div className="agent-pill-list">
                              {friend.agentBreakdown.map(a => (
                                <AgentBadge key={a.src} src={a.src} pct={a.pct} short />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <VesselMini totalLitres={friend.totalLitres} levels={levels} lang={lang} />
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Side panel: single Invitations card with labeled divider before outgoing invites */}
        <aside className="card friends-side invites-card" aria-labelledby="invites-heading">
          <div className="friends-section-head">
            <h2 id="invites-heading">{L("Zaproszenia", "Invitations")}</h2>
            {data.incoming.length > 0 && <span className="friends-count accent">{data.incoming.length}</span>}
          </div>

          {data.incoming.length === 0 ? (
            <p className="muted invites-empty">
              {L("Brak oczekujących zaproszeń.", "No pending invitations.")}
            </p>
          ) : (
            <ul className="invites-list">
              {data.incoming.map(inv => (
                <li key={inv.id} className="invite-item">
                  <div className="invite-person">
                    <span className="friend-avatar sm" aria-hidden="true">
                      {initialsOf(inv.name)}
                    </span>
                    <div className="invite-meta">
                      <b className="invite-name">{inv.name}</b>
                      <span className="invite-email">{inv.email}</span>
                    </div>
                  </div>
                  <div className="invite-actions">
                    <button
                      type="button"
                      className="friend-icon-btn accept"
                      disabled={busyId === inv.id}
                      title={L("Akceptuj", "Accept")}
                      aria-label={L(`Akceptuj zaproszenie od ${inv.name}`, `Accept invitation from ${inv.name}`)}
                      onClick={() => onRespond(inv.id, "accept", inv.name)}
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
                      aria-label={L(`Odrzuć zaproszenie od ${inv.name}`, `Decline invitation from ${inv.name}`)}
                      onClick={() => onRespond(inv.id, "decline", inv.name)}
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

          {data.outgoing.length > 0 && (
            <>
              <div className="invites-divider" role="separator">
                <span>{L("Poniżej wysłane", "Sent below")} ({data.outgoing.length})</span>
              </div>
              <ul className="invites-list" aria-label={L("Wysłane zaproszenia", "Sent invitations")}>
                {data.outgoing.map(inv => (
                  <li key={inv.id} className="invite-item">
                    <div className="invite-person">
                      <span className="friend-avatar sm" aria-hidden="true">
                        {initialsOf(inv.name)}
                      </span>
                      <div className="invite-meta">
                        <b className="invite-name">{inv.name}</b>
                        <span className="invite-email">{inv.email}</span>
                      </div>
                    </div>
                    <div className="invite-actions">
                      <button
                        type="button"
                        className="friend-icon-btn decline"
                        disabled={busyId === inv.id}
                        title={L("Anuluj zaproszenie", "Cancel invitation")}
                        aria-label={L(`Anuluj zaproszenie do ${inv.name}`, `Cancel invitation to ${inv.name}`)}
                        onClick={() => onRemove(inv.id, inv.name)}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
