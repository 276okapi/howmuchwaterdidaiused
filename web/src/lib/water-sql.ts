// Shared SQL expressions for extracting turn metrics from cw_turn.data JSON.
// Litres always come from token counts (never from the agent's own h2o field): see water-core.mjs.
import { jsonNumSql as coreNum, turnLitresSql as coreLitres } from "./water-core.mjs";

/** Safe SQL expression extracting a numeric JSON property (MariaDB 10.5+ & MySQL 5.7+/8.x). */
export function jsonNumSql(field: string, fallbackZero = false, column = "data"): string {
  return coreNum(field, fallbackZero, column);
}

/** SQL expression + bind params for one turn's water usage in litres (from tokens only). */
export function turnLitresSql(column = "data"): { sql: string; params: number[] } {
  return coreLitres(column);
}
