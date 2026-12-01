// Pairing the desktop app (macOS / Linux) with an account, like signing in on a TV:
//  1. the app: POST /api/agent/pair            -> { id, code, secret, url }
//  2. the user opens url (/agent/connect?code=…), signed in, and confirms the code
//  3. the app polls GET /api/agent/pair/<id> with the secret -> the agent key, handed out once
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import { getAgentKey } from "./agent-key";

export const PAIR_TTL_MIN = 15;
// no 0/O, 1/I/L: the code is read off one screen and checked on another
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

let tableReady: Promise<unknown> | null = null;
function ensureTable() {
  tableReady ??= getPool().query(`CREATE TABLE IF NOT EXISTS cw_agent_pair (
    id VARCHAR(36) NOT NULL, code VARCHAR(9) NOT NULL, secret_hash CHAR(64) NOT NULL,
    device VARCHAR(100) NULL, user_id VARCHAR(36) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), expires_at DATETIME(3) NOT NULL,
    approved_at DATETIME(3) NULL, collected_at DATETIME(3) NULL,
    PRIMARY KEY (id), UNIQUE KEY uq_cw_agent_pair_code (code),
    CONSTRAINT fk_cw_agent_pair_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
  ) ENGINE=InnoDB`).catch(e => { tableReady = null; throw e; });
  return tableReady;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** "abcd1234", "ABCD 1234" -> "ABCD-1234"; null when it can't be a code. */
export function normalizeCode(raw: string | null | undefined) {
  const c = (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : null;
}

function newCode() {
  let c = "";
  for (let i = 0; i < 8; i++) c += ALPHABET[randomInt(ALPHABET.length)];
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

export async function createPair(device: string | null) {
  await ensureTable();
  const pool = getPool();
  // old rows are of no use to anyone
  await pool.query("DELETE FROM cw_agent_pair WHERE expires_at < NOW(3) - INTERVAL 1 DAY");
  const id = randomUUID();
  const secret = randomBytes(32).toString("hex");
  for (let attempt = 0; ; attempt++) {
    const code = newCode();
    try {
      await pool.query(
        `INSERT INTO cw_agent_pair (id, code, secret_hash, device, expires_at)
         VALUES (?, ?, ?, ?, NOW(3) + INTERVAL ${PAIR_TTL_MIN} MINUTE)`,
        [id, code, sha(secret), device ? device.slice(0, 100) : null],
      );
      return { id, code, secret };
    } catch (e) {
      if ((e as { code?: string }).code !== "ER_DUP_ENTRY" || attempt > 4) throw e;
    }
  }
}

export type PairInfo = { code: string; device: string | null; approved: boolean; expired: boolean };

/** For the confirmation page. */
export async function findPair(code: string): Promise<PairInfo | null> {
  await ensureTable();
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT code, device, user_id, expires_at < NOW(3) AS expired FROM cw_agent_pair WHERE code = ?", [code]);
  const r = rows[0];
  return r ? { code: r.code, device: r.device, approved: !!r.user_id, expired: !!r.expired } : null;
}

/** The signed-in user confirms the code. False when it is unknown, expired or already used. */
export async function approvePair(code: string, userId: string) {
  await ensureTable();
  const [res] = await getPool().query<import("mysql2").ResultSetHeader>(
    `UPDATE cw_agent_pair SET user_id = ?, approved_at = NOW(3)
      WHERE code = ? AND user_id IS NULL AND expires_at >= NOW(3)`, [userId, code]);
  return res.affectedRows === 1;
}

export type PollResult =
  | { status: "pending" }
  | { status: "approved"; apiKey: string }
  | { status: "expired" }
  | { status: "unknown" };

/** The app asks whether the code was confirmed. The key is handed out once. */
export async function pollPair(id: string, secret: string): Promise<PollResult> {
  await ensureTable();
  const pool = getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT secret_hash, user_id, collected_at, expires_at < NOW(3) AS expired FROM cw_agent_pair WHERE id = ?", [id]);
  const r = rows[0];
  if (!r || r.secret_hash !== sha(secret)) return { status: "unknown" };
  if (r.collected_at) return { status: "expired" };
  if (!r.user_id) return r.expired ? { status: "expired" } : { status: "pending" };
  const [res] = await pool.query<import("mysql2").ResultSetHeader>(
    "UPDATE cw_agent_pair SET collected_at = NOW(3) WHERE id = ? AND collected_at IS NULL", [id]);
  if (res.affectedRows !== 1) return { status: "expired" };
  const { key } = await getAgentKey(r.user_id);
  return { status: "approved", apiKey: key };
}
