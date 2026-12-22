// Aggregate community stats across all registered users and turns (never exposes prompt content).
// Water and prompts come from cw_user_day (litres computed from tokens on the server, implausible
// turns and days left out), the same numbers as the ranking and the shared sea.
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import { SEA } from "./water";
import { jsonNumSql } from "./water-sql";

export type GlobalStats = {
  users: number;
  activeUsers: number;
  prompts: number;
  totalLitres: number;
  totalSeconds: number;
  /** the shared sea everybody fills together */
  sea: { litres: number; pl: string; en: string; pct: number };
};

export async function getGlobalStats(): Promise<GlobalStats> {
  const pool = getPool();
  const [[userRow]] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS users FROM cw_user WHERE COALESCE(isAnonymous, 0) = 0",
  );
  const [[dayRow]] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(SUM(d.prompts), 0) AS prompts, COUNT(DISTINCT d.user_id) AS active_users,
            COALESCE(SUM(d.litres), 0) AS total_litres
     FROM cw_user_day d
     JOIN cw_user u ON u.id = d.user_id
     WHERE d.flagged = 0 AND COALESCE(u.isAnonymous, 0) = 0`,
  );
  const [[timeRow]] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(SUM(${jsonNumSql("a", true)}), 0) AS total_seconds
     FROM cw_turn t
     JOIN cw_user u ON u.id = t.user_id
     WHERE t.flagged = 0 AND COALESCE(u.isAnonymous, 0) = 0`,
  );
  const totalLitres = Math.max(0, Number(dayRow?.total_litres ?? 0));
  return {
    users: Number(userRow?.users ?? 0),
    activeUsers: Number(dayRow?.active_users ?? 0),
    prompts: Number(dayRow?.prompts ?? 0),
    totalLitres,
    totalSeconds: Math.max(0, Number(timeRow?.total_seconds ?? 0)),
    sea: { ...SEA, pct: SEA.litres > 0 ? Math.min(100, (totalLitres / SEA.litres) * 100) : 0 },
  };
}
