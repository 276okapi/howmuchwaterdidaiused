// Public share card: a link the user turns on (and off) themselves. The card shows water of the
// last 30 days compared with a tank from the "poziomy" ladder, under the ranking nickname or
// "Someone": never the name or e-mail. Turning sharing off deletes the token, so old links 404.
import { randomBytes } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import type { Lang } from "./i18n";
import { isUnit, type Unit } from "./units.mjs";

export const SHARE_DAYS = 30;
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export type ShareCard = {
  nickname: string | null;
  lang: Lang;
  /** the unit of the person who shares the card */
  unit: Unit;
  litres: number;
  prompts: number;
  litresPerPrompt: number;
};

export type Tank = { litres: number; pl: string; en: string; plD?: string };

export async function getShareToken(userId: string): Promise<string | null> {
  const [rows] = await getPool().query<RowDataPacket[]>("SELECT token FROM cw_share WHERE user_id = ? LIMIT 1", [userId]);
  return rows[0] ? String(rows[0].token) : null;
}

/** Turns sharing on (idempotent) and returns the token. */
export async function enableShare(userId: string, lang: Lang): Promise<string> {
  const existing = await getShareToken(userId);
  if (existing) return existing;
  const token = randomBytes(16).toString("base64url"); // 22 characters
  await getPool().query("INSERT INTO cw_share (user_id, token, lang) VALUES (?, ?, ?)", [userId, token, lang === "en" ? "en" : "pl"]);
  return token;
}

export async function disableShare(userId: string): Promise<void> {
  await getPool().query("DELETE FROM cw_share WHERE user_id = ?", [userId]);
}

/** What a public card shows; null for an unknown (or switched-off) token. */
export async function getShareCard(token: string): Promise<ShareCard | null> {
  if (!TOKEN_RE.test(token)) return null;
  const pool = getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT s.user_id, s.lang, r.nickname, p.water_unit FROM cw_share s
     LEFT JOIN cw_ranking r ON r.user_id = s.user_id
     LEFT JOIN cw_profile p ON p.user_id = s.user_id
     WHERE s.token = ? LIMIT 1`,
    [token],
  );
  const s = rows[0];
  if (!s) return null;
  const from = new Date(Date.now() - (SHARE_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const [[sum]] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(SUM(litres), 0) AS litres, COALESCE(SUM(prompts), 0) AS prompts
     FROM cw_user_day WHERE user_id = ? AND flagged = 0 AND day >= ?`,
    [s.user_id, from],
  );
  const litres = Math.max(0, Number(sum?.litres ?? 0));
  const prompts = Number(sum?.prompts ?? 0);
  return {
    nickname: s.nickname ? String(s.nickname) : null,
    lang: s.lang === "en" ? "en" : "pl",
    unit: isUnit(s.water_unit) ? s.water_unit : "l",
    litres,
    prompts,
    litresPerPrompt: prompts > 0 ? litres / prompts : 0,
  };
}

/** The biggest tank of the ladder that fits into `litres`, with how many of it (e.g. 2 x bathtub). */
export function compareToTank(litres: number, levels: unknown[] | null): { tank: Tank; count: number } | null {
  const tanks: Tank[] = (levels ?? [])
    .map(l => l as Record<string, unknown>)
    .map(l => ({ litres: Number(l.litry ?? l.l ?? 0), pl: String(l.pl ?? ""), en: String(l.en ?? ""), plD: l.plD ? String(l.plD) : undefined }))
    .filter(t => t.litres > 0 && t.pl)
    .sort((a, b) => a.litres - b.litres);
  let best: Tank | null = null;
  for (const t of tanks) if (t.litres <= litres) best = t;
  if (!best) return null;
  return { tank: best, count: Math.floor((litres / best.litres) * 10) / 10 };
}
