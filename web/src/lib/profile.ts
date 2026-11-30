// "About you" answers (cw_profile): asked once after the first sign-in, editable on the Account page.
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import type { Profile } from "./profile-options";

let tableReady: Promise<unknown> | null = null;
function ensureTable() {
  tableReady ??= getPool().query(`CREATE TABLE IF NOT EXISTS cw_profile (
    user_id VARCHAR(36) NOT NULL, gender VARCHAR(20) NOT NULL, occupation VARCHAR(30) NOT NULL,
    occupation_other VARCHAR(100) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id),
    CONSTRAINT fk_cw_profile_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
  ) ENGINE=InnoDB`).catch(e => { tableReady = null; throw e; });
  return tableReady;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  await ensureTable();
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT gender, occupation, occupation_other FROM cw_profile WHERE user_id = ?", [userId]);
  const r = rows[0];
  return r ? { gender: r.gender, occupation: r.occupation, occupationOther: r.occupation_other } : null;
}

export async function saveProfile(userId: string, p: Profile) {
  await ensureTable();
  await getPool().query(
    `INSERT INTO cw_profile (user_id, gender, occupation, occupation_other) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE gender = VALUES(gender), occupation = VALUES(occupation), occupation_other = VALUES(occupation_other)`,
    [userId, p.gender, p.occupation, p.occupationOther]);
}
