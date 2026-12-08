// Ranking "our shared sea": everybody's water fills one sea; users who opted in are listed under a
// nickname (never name or e-mail). Visible to signed-in users only. Numbers come from cw_user_day
// (server-side litres, implausible days left out), so a forged h2o in a request cannot win.
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import { SEA } from "./water";

export const PERIODS = ["week", "month", "all"] as const;
export type Period = (typeof PERIODS)[number];
export const NICK_MIN = 3;
export const NICK_MAX = 32;
const TOP = 100;

export type RankingSettings = { optIn: boolean; nickname: string | null };
export const METRICS = ["efficiency", "litres"] as const;
/** efficiency = fewest litres per prompt (needs EFFICIENCY_MIN_PROMPTS), litres = most water */
export type Metric = (typeof METRICS)[number];
export const EFFICIENCY_MIN_PROMPTS = 50;

export type LeaderRow = {
  rank: number;
  nickname: string;
  litres: number;
  prompts: number;
  litresPerPrompt: number;
  isMe: boolean;
};
export type Leaderboard = {
  period: Period;
  metric: Metric;
  sea: { litres: number; pl: string; en: string; filledLitres: number; pct: number };
  me: RankingSettings & { litres: number; prompts: number; litresPerPrompt: number; rank: number | null; seaPct: number };
  participants: number;
  rows: LeaderRow[];
};

export const isMetric = (m: unknown): m is Metric => typeof m === "string" && (METRICS as readonly string[]).includes(m);
export const isPeriod = (p: unknown): p is Period => typeof p === "string" && (PERIODS as readonly string[]).includes(p);

// Names that pretend to be staff or a brand, plus a few obvious slurs. Not a full moderation system.
// Long words are blocked anywhere in the name; short ones only as a whole word ("principal" is fine).
const BLOCKED_ANYWHERE = ["anthropic", "openai", "howmuchwater", "kurwa", "pierdol", "jebac", "jebać", "nigger", "nigga", "hitler"];
const BLOCKED_WORDS = ["admin", "administrator", "moderator", "support", "official", "oficjalny", "claude", "chuj", "cipa", "pizda", "fuck", "shit"];

/** Normalised nickname, or an error message (PL / EN). */
export function checkNickname(raw: unknown): { ok: true; nickname: string } | { ok: false; pl: string; en: string } {
  const nick = String(raw ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
  if (nick.length < NICK_MIN || nick.length > NICK_MAX) {
    return { ok: false, pl: `Pseudonim musi mieć od ${NICK_MIN} do ${NICK_MAX} znaków.`, en: `The nickname must be ${NICK_MIN} to ${NICK_MAX} characters long.` };
  }
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(nick)) {
    return { ok: false, pl: "Dozwolone są litery, cyfry, spacja, kropka, _ i -.", en: "Use letters, digits, space, dot, _ and - only." };
  }
  const lower = nick.toLowerCase();
  const flat = lower.replace(/[^\p{L}\p{N}]/gu, "");
  const words = lower.split(/[^\p{L}]+/u);
  if (BLOCKED_ANYWHERE.some(w => flat.includes(w)) || BLOCKED_WORDS.some(w => words.includes(w))) {
    return { ok: false, pl: "Ten pseudonim jest niedozwolony.", en: "This nickname is not allowed." };
  }
  return { ok: true, nickname: nick };
}

export async function getRankingSettings(userId: string): Promise<RankingSettings> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT nickname, opt_in FROM cw_ranking WHERE user_id = ? LIMIT 1",
    [userId],
  );
  const r = rows[0];
  return r ? { optIn: Number(r.opt_in) === 1, nickname: String(r.nickname) } : { optIn: false, nickname: null };
}

/** Saves the opt-in and nickname. A nickname is required to opt in; it stays reserved after opting out. */
export async function saveRankingSettings(
  userId: string,
  optIn: boolean,
  rawNickname: unknown,
): Promise<{ ok: true; settings: RankingSettings } | { ok: false; pl: string; en: string }> {
  const current = await getRankingSettings(userId);
  const given = String(rawNickname ?? "").trim();
  if (!given && !current.nickname) {
    if (!optIn) return { ok: true, settings: current };
    return { ok: false, pl: "Podaj pseudonim, pod którym pokażemy Cię w rankingu.", en: "Choose a nickname to show in the ranking." };
  }
  const check = given ? checkNickname(given) : { ok: true as const, nickname: current.nickname! };
  if (!check.ok) return check;
  try {
    // not INSERT ... ON DUPLICATE KEY UPDATE: a taken nickname would then update its owner's row
    const pool = getPool();
    if (current.nickname !== null) {
      await pool.query("UPDATE cw_ranking SET nickname = ?, opt_in = ? WHERE user_id = ?", [check.nickname, optIn ? 1 : 0, userId]);
    } else {
      await pool.query("INSERT INTO cw_ranking (user_id, nickname, opt_in) VALUES (?, ?, ?)", [userId, check.nickname, optIn ? 1 : 0]);
    }
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      return { ok: false, pl: "Ten pseudonim jest już zajęty.", en: "This nickname is already taken." };
    }
    throw err;
  }
  return { ok: true, settings: { optIn, nickname: check.nickname } };
}

/** First UTC day of the period, or null for "all time". */
function periodStart(period: Period, now = new Date()): string | null {
  if (period === "all") return null;
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - (period === "week" ? 6 : 29));
  return d.toISOString().slice(0, 10);
}

export async function getLeaderboard(userId: string, period: Period = "week", metric: Metric = "litres"): Promise<Leaderboard> {
  const pool = getPool();
  const from = periodStart(period);
  const dayFilter = from ? "AND d.day >= ?" : "";
  const dayParams = from ? [from] : [];
  const efficiency = metric === "efficiency";

  const [[sea]] = await pool.query<RowDataPacket[]>(
    "SELECT COALESCE(SUM(litres), 0) AS litres FROM cw_user_day WHERE flagged = 0",
  );
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT d.user_id, r.nickname, SUM(d.litres) AS litres, SUM(d.prompts) AS prompts,
            SUM(d.litres) / NULLIF(SUM(d.prompts), 0) AS lpp
     FROM cw_user_day d
     JOIN cw_ranking r ON r.user_id = d.user_id AND r.opt_in = 1
     WHERE d.flagged = 0 ${dayFilter}
     GROUP BY d.user_id, r.nickname
     ${efficiency ? "HAVING SUM(d.prompts) >= ? AND SUM(d.litres) > 0" : "HAVING SUM(d.litres) > 0"}
     ORDER BY ${efficiency ? "lpp ASC, prompts DESC" : "litres DESC, prompts DESC"}, r.nickname ASC`,
    efficiency ? [...dayParams, EFFICIENCY_MIN_PROMPTS] : dayParams,
  );
  const [[mine]] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(SUM(d.litres), 0) AS litres, COALESCE(SUM(d.prompts), 0) AS prompts,
            (SELECT COALESCE(SUM(litres), 0) FROM cw_user_day WHERE user_id = ? AND flagged = 0) AS all_litres
     FROM cw_user_day d WHERE d.user_id = ? AND d.flagged = 0 ${dayFilter}`,
    [userId, userId, ...dayParams],
  );
  const settings = await getRankingSettings(userId);

  // equal scores share a rank (1, 2, 2, 4)
  const score = (r: LeaderRow) => (efficiency ? r.litresPerPrompt : r.litres);
  const all: LeaderRow[] = [];
  rows.forEach((r, i) => {
    const row: LeaderRow = {
      rank: i + 1,
      nickname: String(r.nickname),
      litres: Number(r.litres),
      prompts: Number(r.prompts),
      litresPerPrompt: Number(r.lpp ?? 0),
      isMe: String(r.user_id) === userId,
    };
    const prev = all[i - 1];
    if (prev && Math.abs(score(prev) - score(row)) < 1e-9) row.rank = prev.rank;
    all.push(row);
  });
  const meRow = all.find(r => r.isMe);
  const filled = Math.max(0, Number(sea?.litres ?? 0));
  const allMine = Math.max(0, Number(mine?.all_litres ?? 0));
  const myLitres = Math.max(0, Number(mine?.litres ?? 0));
  const myPrompts = Number(mine?.prompts ?? 0);

  return {
    period,
    metric,
    sea: { ...SEA, filledLitres: filled, pct: SEA.litres > 0 ? Math.min(100, (filled / SEA.litres) * 100) : 0 },
    me: {
      ...settings,
      litres: myLitres,
      prompts: myPrompts,
      litresPerPrompt: myPrompts > 0 ? myLitres / myPrompts : 0,
      rank: meRow?.rank ?? null,
      seaPct: SEA.litres > 0 ? (allMine / SEA.litres) * 100 : 0,
    },
    participants: all.length,
    rows: all.slice(0, TOP),
  };
}
