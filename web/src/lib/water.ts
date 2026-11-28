// One shared water conversion for everybody (fair ranking): litres per million tokens.
// Same defaults as woda.json in the local report. Can be overridden in .env.
export const WATER = {
  in: Number(process.env.WATER_L_PER_MTOK_IN ?? 20),
  cw: Number(process.env.WATER_L_PER_MTOK_CACHE_WRITE ?? 20),
  cr: Number(process.env.WATER_L_PER_MTOK_CACHE_READ ?? 2),
  out: Number(process.env.WATER_L_PER_MTOK_OUT ?? 100),
  pool: 2_500_000,
};

/** Tank ladder for the dashboard ("poziomy" in woda.json); null = the report's built-in defaults. */
export async function waterLevels(): Promise<unknown[] | null> {
  try {
    const { readAgentFile } = await import("./agent");
    const j = JSON.parse((await readAgentFile("woda.json")).toString("utf8").replace(/^﻿/, ""));
    return Array.isArray(j.poziomy) && j.poziomy.length ? j.poziomy : null;
  } catch {
    return null;
  }
}
