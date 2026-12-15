// Creates / updates the tables in the database from DATABASE_URL:
//  - Better Auth tables (cw_user, cw_session, cw_account, cw_verification, cw_apikey, cw_rate_limit)
//  - application tables from db/schema.sql (cw_turn)
// Safe to run many times: only missing tables and columns are added.
//
//   npm run migrate            apply
//   npm run migrate -- --sql   print the SQL only, change nothing
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const f of [".env.local", ".env"]) {
  const p = path.join(root, f);
  if (existsSync(p)) process.loadEnvFile(p);
}

const { getMigrations } = await import("better-auth/db/migration");
const { authOptions } = await import("../src/lib/auth-options.mjs");
const { getPool } = await import("../src/lib/db.mjs");
const { refreshUserDays, turnLitresSql, TURN_FLAG_LITRES } = await import("../src/lib/water-core.mjs");

const dryRun = process.argv.includes("--sql");
const pool = getPool();
const appSql = readFileSync(path.join(root, "db", "schema.sql"), "utf8")
  // statements end with ";" at the end of a line (a "-- comment" may follow it)
  .split(/;[ \t]*(?:--[^\n]*)?$/m)
  .map(s => s.trim())
  .filter(s => s && !/^(--[^\n]*\n?)+$/.test(s));

async function addColumn(table, column, ddl) {
  const [[c]] = await pool.query(
    `SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  if (Number(c.n) > 0) return false;
  await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  console.log(`Migracja ${table}: dodano kolumnę ${column}`);
  return true;
}

async function migrateCompetition() {
  // anti-cheat flag on turns: mark old implausible turns once, when the column appears
  if (await addColumn("cw_turn", "flagged", "TINYINT(1) NOT NULL DEFAULT 0 AFTER data")) {
    const lit = turnLitresSql("data");
    const [res] = await pool.query(`UPDATE cw_turn SET flagged = 1 WHERE ${lit.sql} > ?`, [...lit.params, TURN_FLAG_LITRES]);
    console.log(`Migracja cw_turn: oznaczono ${res.affectedRows} podejrzanych tur`);
  }
  await addColumn("cw_group", "goal_litres", "DECIMAL(20, 3) NULL");
  await addColumn("cw_group", "goal_tank", "VARCHAR(32) NULL");
  await addColumn("cw_group", "goal_started_at", "DATETIME(3) NULL");
  await addColumn("cw_group", "goal_deadline", "DATE NULL");
  await addColumn("cw_group", "goal_reached_at", "DATETIME(3) NULL");
  await addColumn("cw_group", "share_member_stats", "TINYINT(1) NOT NULL DEFAULT 0");
  await addColumn("cw_group_member", "hide_stats", "TINYINT(1) NOT NULL DEFAULT 0");

  // daily sums: fill once from existing turns (later kept up to date by /api/ingest)
  const [[days]] = await pool.query("SELECT COUNT(*) AS n FROM cw_user_day");
  const [[turns]] = await pool.query("SELECT COUNT(*) AS n FROM cw_turn");
  if (Number(days.n) === 0 && Number(turns.n) > 0) {
    await refreshUserDays(pool);
    console.log("Migracja cw_user_day: przeliczono dzienne sumy");
  }
}

async function migrateProfile() {
  await addColumn("cw_profile", "age", "VARCHAR(20) NULL AFTER occupation_other");
  await addColumn("cw_profile", "water_unit", "VARCHAR(3) NOT NULL DEFAULT 'l' AFTER age");
}

async function migrateExistingTables() {
  // Add cw_turn.source and multi-source indexes if upgrading an existing database.
  const [[col]] = await pool.query(
    `SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cw_turn' AND COLUMN_NAME = 'source'`,
  );
  if (Number(col.n) === 0) {
    await pool.query(
      "ALTER TABLE cw_turn ADD COLUMN source VARCHAR(32) NOT NULL DEFAULT 'claude-code' AFTER user_id",
    );
    await pool.query(
      `UPDATE cw_turn
       SET source = COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(data, '$.src')), ''), 'claude-code')`,
    );
    console.log("Migracja cw_turn: dodano kolumnę source");
  }

  const [[uq]] = await pool.query(
    `SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cw_turn'
       AND INDEX_NAME = 'uq_cw_turn' AND COLUMN_NAME = 'source'`,
  );
  if (Number(uq.n) === 0) {
    await pool.query(
      "ALTER TABLE cw_turn DROP INDEX uq_cw_turn, ADD UNIQUE KEY uq_cw_turn (user_id, source, sid, started_at)",
    );
    console.log("Migracja cw_turn: zaktualizowano klucz uq_cw_turn");
  }

  const [[ix]] = await pool.query(
    `SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cw_turn'
       AND INDEX_NAME = 'ix_cw_turn_user_source_time'`,
  );
  if (Number(ix.n) === 0) {
    await pool.query(
      "ALTER TABLE cw_turn ADD KEY ix_cw_turn_user_source_time (user_id, source, started_at)",
    );
    console.log("Migracja cw_turn: dodano indeks ix_cw_turn_user_source_time");
  }
}

try {
  const { toBeCreated, toBeAdded, runMigrations, compileMigrations } = await getMigrations(authOptions());
  if (dryRun) {
    console.log(await compileMigrations());
    console.log(appSql.join(";\n\n") + ";");
  } else {
    if (toBeCreated.length || toBeAdded.length) {
      await runMigrations();
      console.log("Better Auth: nowe tabele:", toBeCreated.map(t => t.table).join(", ") || "-",
        "| nowe kolumny w:", toBeAdded.map(t => t.table).join(", ") || "-");
    } else {
      console.log("Better Auth: schemat aktualny");
    }
    // cw_turn may predate the flagged column, which the new cw_user_day logic needs: tables first,
    // then columns, then backfill
    for (const stmt of appSql) await pool.query(stmt);
    await migrateExistingTables();
    await migrateCompetition();
    await migrateProfile();
    console.log("Tabele aplikacji: OK");
  }
} finally {
  await pool.end();
}
