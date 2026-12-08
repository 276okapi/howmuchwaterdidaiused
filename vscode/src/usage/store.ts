// The reader's state on disk: one JSON file, written atomically (tmp + rename), like the agent's cache.
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Rates } from "./reader";

export async function loadJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

export async function saveJson(file: string, value: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value), "utf8");
  await fs.rename(tmp, file);
}

/** The rates from woda.json (the copy of report/woda.json); the same defaults as the agent when it is broken. */
export async function loadRates(file: string): Promise<{ rates: Rates; pool: number }> {
  const rates: Rates = { in: 20, cw: 20, cr: 2, out: 100 };
  let pool = 2_500_000;
  const j = (await loadJson(file)) as { litryNaMilionTokenow?: Partial<Rates>; basenOlimpijskiLitry?: number } | null;
  const f = j?.litryNaMilionTokenow;
  if (f && typeof f === "object") {
    for (const k of ["in", "cw", "cr", "out"] as const) if (Number.isFinite(Number(f[k]))) rates[k] = Number(f[k]);
  }
  if (j?.basenOlimpijskiLitry) pool = Number(j.basenOlimpijskiLitry);
  return { rates, pool };
}
