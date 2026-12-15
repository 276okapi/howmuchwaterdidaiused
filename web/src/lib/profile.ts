// "About you" answers (cw_profile): asked once after the first sign-in, editable on the Account page.
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.mjs";
import type { Profile } from "./profile-options";
import { isUnit, type Unit } from "./units.mjs";

let tableReady: Promise<unknown> | null = null;
function ensureTable() {
  tableReady ??= getPool().query(`CREATE TABLE IF NOT EXISTS cw_profile (
    user_id VARCHAR(36) NOT NULL, gender VARCHAR(20) NOT NULL, occupation VARCHAR(30) NOT NULL,
    occupation_other VARCHAR(100) NULL, age VARCHAR(20) NULL, water_unit VARCHAR(3) NOT NULL DEFAULT 'l',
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
    "SELECT gender, occupation, occupation_other, age, water_unit FROM cw_profile WHERE user_id = ?", [userId]);
  const r = rows[0];
  return r ? { gender: r.gender, occupation: r.occupation, occupationOther: r.occupation_other, age: r.age, unit: isUnit(r.water_unit) ? r.water_unit : "l" } : null;
}

/** The unit the user sees water in; litres until they choose. */
export async function getUnit(userId: string | undefined): Promise<Unit> {
  return (userId ? await getProfile(userId) : null)?.unit ?? "l";
}

/** Changes only the unit (the switch on the Account page). False when there is no profile yet. */
export async function saveUnit(userId: string, unit: Unit): Promise<boolean> {
  if (!(await getProfile(userId))) return false;
  await getPool().query("UPDATE cw_profile SET water_unit = ? WHERE user_id = ?", [unit, userId]);
  return true;
}

export async function saveProfile(userId: string, p: Profile) {
  await ensureTable();
  await getPool().query(
    `INSERT INTO cw_profile (user_id, gender, occupation, occupation_other, age, water_unit) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE gender = VALUES(gender), occupation = VALUES(occupation), occupation_other = VALUES(occupation_other),
       age = VALUES(age), water_unit = VALUES(water_unit)`,
    [userId, p.gender, p.occupation, p.occupationOther, p.age, p.unit]);
}
