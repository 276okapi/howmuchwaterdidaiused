// Water conversion and anti-cheat rules shared by the site, `npm run migrate` and the tests.
// Litres are always computed on the server from token counts: the agent's own "h2o" field is kept
// for the user's report but never counts in rankings, group goals or community totals.

/** Litres of water per million tokens (one conversion for everybody = a fair ranking). */
export const WATER = {
  in: Number(process.env.WATER_L_PER_MTOK_IN ?? 20),
  cw: Number(process.env.WATER_L_PER_MTOK_CACHE_WRITE ?? 20),
  cr: Number(process.env.WATER_L_PER_MTOK_CACHE_READ ?? 2),
  out: Number(process.env.WATER_L_PER_MTOK_OUT ?? 100),
  pool: 2_500_000,
};

/** The shared "sea" that every user fills together (litres). Default: 10 Olympic pools. */
export const SEA = {
  litres: Number(process.env.SEA_LITRES ?? 25_000_000),
  pl: process.env.SEA_NAME_PL ?? "Wspólne morze",
  en: process.env.SEA_NAME_EN ?? "Our shared sea",
};

// Hard limits per turn: a turn above any of them is rejected by /api/ingest. Far above real use
// (largest real turns seen: 32M cache-read tokens, 470k cache-write, 100k output, 1 h active).
export const TURN_LIMITS = {
  in: 50_000_000,
  cw: 50_000_000,
  cr: 2_000_000_000,
  o: 10_000_000,
  a: 86_400,
  usd: 10_000,
  usds: 10_000,
  h2o: 1_000_000,
};
/** Longest accepted turn (end minus start). */
export const MAX_TURN_MS = 48 * 3600 * 1000;

/** A turn above this many litres is stored but flagged: it does not count in rankings. */
export const TURN_FLAG_LITRES = 250;
/** A user's UTC day above this many litres is flagged as a whole. Real heavy use is ~430 L/day. */
export const DAY_FLAG_LITRES = 3_000;

const num = v => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** Litres of one turn computed from its tokens (ignores the client's h2o). */
export function turnLitres(t, w = WATER) {
  return (num(t.in) * w.in + num(t.cw) * w.cw + num(t.cr) * w.cr + num(t.o) * w.out) / 1_000_000;
}

/** Error text if a (numerically valid) turn breaks a hard limit, otherwise null. */
export function checkTurnLimits(t) {
  for (const [k, max] of Object.entries(TURN_LIMITS)) {
    if (typeof t[k] === "number" && t[k] > max) return `pole ${k} powyżej limitu (${max})`;
  }
  if (Date.parse(t.e) - Date.parse(t.s) > MAX_TURN_MS) return "tura dłuższa niż 48 h";
  return null;
}

/** Accepted, but too big to count in rankings without a human look. */
export function isSuspiciousTurn(t, w = WATER) {
  return turnLitres(t, w) > TURN_FLAG_LITRES;
}

/** Safe SQL expression extracting a numeric JSON property of cw_turn.data (MariaDB 10.5+, MySQL 5.7+). */
export function jsonNumSql(field, fallbackZero = false, column = "data") {
  const expr = `CASE WHEN JSON_TYPE(JSON_EXTRACT(${column}, '$.${field}')) IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(${column}, '$.${field}') AS DECIMAL(24, 6)) END`;
  return fallbackZero ? `COALESCE(${expr}, 0)` : expr;
}

/** SQL expression + bind params for one turn's litres, from tokens only. */
export function turnLitresSql(column = "data", w = WATER) {
  const sql = `((
      ${jsonNumSql("in", true, column)} * ? +
      ${jsonNumSql("cw", true, column)} * ? +
      ${jsonNumSql("cr", true, column)} * ? +
      ${jsonNumSql("o", true, column)} * ?
    ) / 1000000)`;
  return { sql, params: [w.in, w.cw, w.cr, w.out] };
}

/**
 * Recomputes cw_user_day (UTC daily sums used by the ranking, group goals and community totals)
 * for one user and the UTC days between `fromMs` and `toMs`, or for everybody when userId is null.
 * Flagged turns are left out of litres/prompts; a day above DAY_FLAG_LITRES is flagged as a whole.
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<unknown> }} db
 * @param {string | null} [userId]
 * @param {number | null} [fromMs]
 * @param {number | null} [toMs]
 */
export async function refreshUserDays(db, userId = null, fromMs = null, toMs = null) {
  const lit = turnLitresSql("data");
  const where = [];
  const params = [...lit.params, ...lit.params, DAY_FLAG_LITRES];
  if (userId !== null) {
    where.push("user_id = ?");
    params.push(userId);
  }
  if (fromMs !== null && toMs !== null) {
    const day = 86_400_000;
    where.push("started_at >= ? AND started_at < ?");
    params.push(new Date(Math.floor(fromMs / day) * day), new Date(Math.floor(toMs / day) * day + day));
  }
  await db.query(
    `INSERT INTO cw_user_day (user_id, day, prompts, litres, flagged_turns, flagged)
     SELECT user_id, DATE(started_at) AS day,
            SUM(flagged = 0),
            COALESCE(SUM(CASE WHEN flagged = 0 THEN ${lit.sql} END), 0),
            SUM(flagged),
            COALESCE(SUM(CASE WHEN flagged = 0 THEN ${lit.sql} END), 0) > ?
     FROM cw_turn
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     GROUP BY user_id, DATE(started_at)
     ON DUPLICATE KEY UPDATE prompts = VALUES(prompts), litres = VALUES(litres),
       flagged_turns = VALUES(flagged_turns), flagged = VALUES(flagged), updated_at = CURRENT_TIMESTAMP(3)`,
    params,
  );
}
