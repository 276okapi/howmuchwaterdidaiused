// Shared SQL expressions for extracting turn metrics from cw_turn.data JSON.
import { WATER } from "./water";

/** Safe SQL expression extracting a numeric JSON property (MariaDB 10.5+ & MySQL 5.7+/8.x). */
export function jsonNumSql(field: string, fallbackZero = false): string {
  const expr = `CASE WHEN JSON_TYPE(JSON_EXTRACT(data, '$.${field}')) IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(data, '$.${field}') AS DECIMAL(20, 6)) END`;
  return fallbackZero ? `COALESCE(${expr}, 0)` : expr;
}

/** SQL expression + bind params for one turn's water usage in litres (uses h2o or falls back to token rates). */
export function turnLitresSql(): { sql: string; params: number[] } {
  const sql = `CASE
    WHEN JSON_TYPE(JSON_EXTRACT(data, '$.h2o')) IN ('INTEGER', 'DOUBLE', 'DECIMAL')
      THEN CAST(JSON_EXTRACT(data, '$.h2o') AS DECIMAL(20, 6))
    ELSE (
      ${jsonNumSql("in", true)} * ? +
      ${jsonNumSql("cw", true)} * ? +
      ${jsonNumSql("cr", true)} * ? +
      ${jsonNumSql("o", true)} * ?
    ) / 1000000
  END`;
  return { sql, params: [WATER.in, WATER.cw, WATER.cr, WATER.out] };
}
