// One shared water conversion for everybody (fair ranking): litres per million tokens.
// Same defaults as woda.json in the local report. Can be overridden in .env (see water-core.mjs).
export { WATER, SEA } from "./water-core.mjs";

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
