// Prompt metrics ("turns") sent by the local agent, stored per user.
// Privacy: the agent removes the prompt text (x, tw) and project names (p) on the user's
// computer unless the user agreed to share them at install time. Shared text is shown
// only in that user's own report.
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import { canonicalJson, computeDayDigests, deduplicateTurns } from "./turn-sync.mjs";
import { checkTurnLimits, isSuspiciousTurn, refreshUserDays } from "./water-core.mjs";

const NUM = ["c", "w", "img", "o", "t", "r", "a", "in", "cr", "cw", "h2o", "usd", "usds", "k"] as const;
const BOOL = ["i", "nx", "q", "pst"] as const;
// strings and their maximum length; x = prompt excerpt, tw = its own words (only if shared)
const STR: Record<string, number> = { p: 120, m: 400, kr: 120, x: 1000, tw: 4000 };
const SRC_RE = /^[a-z0-9-]{1,32}$/;

export type Turn = Record<string, unknown> & { src: string; s: string; e: string; sid: string };

export const MAX_TURNS_PER_REQUEST = 5000;
const MAX_FUTURE_MS = 24 * 3600 * 1000;

export function normalizeSource(raw: unknown, fallback = "claude-code"): string | null {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  return SRC_RE.test(s) ? s : null;
}

/** Validates one turn from the agent and keeps only allowed fields. Returns an error string on bad input. */
export function sanitizeTurn(raw: unknown, defaultSource = "claude-code"): Turn | string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "wiersz nie jest obiektem";
  const r = raw as Record<string, unknown>;
  const s = Date.parse(String(r.s)), e = Date.parse(String(r.e));
  if (!Number.isFinite(s) || !Number.isFinite(e)) return "brak poprawnych dat s/e";
  if (e < s) return "koniec przed początkiem";
  if (s > Date.now() + MAX_FUTURE_MS) return "data z przyszłości";
  if (typeof r.sid !== "string" || !/^[\w-]{1,64}$/.test(r.sid)) return "niepoprawne sid";
  const src = normalizeSource(r.src, defaultSource);
  if (!src) return "niepoprawne pole src";

  const out: Turn = { src, s: new Date(s).toISOString(), e: new Date(e).toISOString(), sid: r.sid };
  for (const k of NUM) {
    if (r[k] === undefined || r[k] === null) continue;
    const v = Number(r[k]);
    if (!Number.isFinite(v) || v < 0) return `niepoprawne pole ${k}`;
    out[k] = v;
  }
  for (const k of BOOL) if (r[k] !== undefined) out[k] = r[k] === true;
  for (const [k, max] of Object.entries(STR)) {
    if (typeof r[k] === "string") out[k] = (r[k] as string).slice(0, max);
  }
  const limit = checkTurnLimits(out);
  if (limit) return limit;
  if (Array.isArray(r.g)) {
    const g = r.g
      .filter((x): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every(n => Number.isFinite(n)))
      .slice(0, 500);
    if (g.length) out.g = g;
  }
  return out;
}

/** Inserts or updates turns for one user, skipping rows whose canonical payload is already stored. */
export async function upsertTurns(userId: string, turns: Turn[]) {
  if (!turns.length) return { total: 0, inserted: 0, updated: 0, skipped: 0, flagged: 0 };
  const { turns: unique } = deduplicateTurns(turns) as { turns: Turn[] };
  const pool = getPool();

  let minMs = Infinity;
  let maxMs = -Infinity;
  for (const t of unique) {
    const ms = Date.parse(t.s);
    if (ms < minMs) minMs = ms;
    if (ms > maxMs) maxMs = ms;
  }

  const [existingRows] = await pool.query<RowDataPacket[]>(
    "SELECT source, sid, started_at, data FROM cw_turn WHERE user_id = ? AND started_at >= ? AND started_at <= ?",
    [userId, new Date(minMs), new Date(maxMs)],
  );
  const existing = new Map<string, string>();
  for (const r of existingRows) {
    const ms = r.started_at instanceof Date ? r.started_at.getTime() : Date.parse(String(r.started_at));
    const parsed = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
    const src = parsed.src || r.source || "claude-code";
    existing.set(`${src}|${r.sid}|${ms}`, canonicalJson({ ...parsed, src }));
  }

  const toWrite: Turn[] = [];
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  for (const t of unique) {
    const key = `${t.src}|${t.sid}|${Date.parse(t.s)}`;
    const prev = existing.get(key);
    if (prev === undefined) {
      inserted++;
      toWrite.push(t);
    } else if (prev !== canonicalJson(t)) {
      updated++;
      toWrite.push(t);
    } else {
      skipped++;
    }
  }

  for (let i = 0; i < toWrite.length; i += 500) {
    const chunk = toWrite.slice(i, i + 500);
    const rows = chunk.map(t => [userId, t.src, t.sid, new Date(t.s), JSON.stringify(t), isSuspiciousTurn(t) ? 1 : 0]);
    await pool.query(
      `INSERT INTO cw_turn (user_id, source, sid, started_at, data, flagged) VALUES ?
       ON DUPLICATE KEY UPDATE data = VALUES(data), flagged = VALUES(flagged), updated_at = CURRENT_TIMESTAMP(3)`,
      [rows],
    );
  }
  const flagged = toWrite.filter(t => isSuspiciousTurn(t)).length;
  if (toWrite.length) {
    let from = Infinity;
    let to = -Infinity;
    for (const t of toWrite) {
      const ms = Date.parse(t.s);
      if (ms < from) from = ms;
      if (ms > to) to = ms;
    }
    await refreshUserDays(pool, userId, from, to);
  }
  return { total: unique.length, inserted, updated, skipped, flagged };
}

export async function getTurns(userId: string): Promise<Turn[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT source, data FROM cw_turn WHERE user_id = ? ORDER BY started_at",
    [userId],
  );
  // MariaDB returns JSON columns as text, MySQL as parsed objects
  return rows.map(r => {
    const parsed = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
    return { ...parsed, src: parsed.src || r.source || "claude-code" };
  });
}

/** Cheap "does this user have any data yet" check (the report layout runs it on every visit). */
export async function hasTurns(userId: string): Promise<boolean> {
  const [rows] = await getPool().query<RowDataPacket[]>("SELECT 1 FROM cw_turn WHERE user_id = ? LIMIT 1", [userId]);
  return rows.length > 0;
}

export async function getLastIngest(userId: string): Promise<Date | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT MAX(updated_at) AS last FROM cw_turn WHERE user_id = ?",
    [userId],
  );
  return rows[0]?.last ?? null;
}

export async function getLastAgentPing(userId: string): Promise<Date | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT a.lastRequest AS last
       FROM cw_agent_key k JOIN cw_apikey a ON a.id = k.apikey_id
      WHERE k.user_id = ?`,
    [userId],
  );
  return rows[0]?.last ?? null;
}

/** Per-day digest map used by agents after reinstall to skip already-stored days. */
export async function getIngestState(userId: string) {
  const turns = await getTurns(userId);
  const lastStartedAt = turns.length ? turns[turns.length - 1].s : null;
  const hasSharedText = turns.some(t => typeof t.x === "string" || typeof t.tw === "string");
  return {
    totalTurns: turns.length,
    lastStartedAt,
    hasSharedText,
    days: computeDayDigests(turns) as Record<string, string>,
  };
}
