// Aggregate community stats across all registered users and turns (never exposes prompt content).
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import { jsonNumSql, turnLitresSql } from "./water-sql";

export type GlobalStats = {
  users: number;
  activeUsers: number;
  prompts: number;
  totalLitres: number;
  totalSeconds: number;
};

export async function getGlobalStats(): Promise<GlobalStats> {
  const pool = getPool();
  const litresExpr = turnLitresSql();

  const [[userRow]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS users FROM cw_user");
  const [[turnRow]] = await pool.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS prompts,
       COUNT(DISTINCT user_id) AS active_users,
       COALESCE(SUM(${litresExpr.sql}), 0) AS total_litres,
       COALESCE(SUM(${jsonNumSql("a", true)}), 0) AS total_seconds
     FROM cw_turn`,
    litresExpr.params,
  );

  return {
    users: Number(userRow?.users ?? 0),
    activeUsers: Number(turnRow?.active_users ?? 0),
    prompts: Number(turnRow?.prompts ?? 0),
    totalLitres: Math.max(0, Number(turnRow?.total_litres ?? 0)),
    totalSeconds: Math.max(0, Number(turnRow?.total_seconds ?? 0)),
  };
}
