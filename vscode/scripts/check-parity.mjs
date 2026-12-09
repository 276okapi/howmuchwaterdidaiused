// Compares the extension's litres with the agent's (agent/unix/howmuchwaterdidaiused.py, compute()):
// the sum of h2o over all turns, total and per day. Both read the same transcripts from scratch.
// The agent runs on a temporary work folder, so its real cache and settings are not touched.
//   npm run parity            (builds out/cli.js first)
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const agent = path.resolve(here, "..", "agent", "unix");
const report = path.resolve(here, "..", "report");
const work = mkdtempSync(path.join(os.tmpdir(), "hmw-parity-"));
try {
  // a price list "checked today", so the agent does not download prices (they do not affect water)
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  writeFileSync(path.join(work, "ceny.json"), JSON.stringify({ override: {}, historia: {}, sprawdzono: today }));

  const py = `
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import howmuchwaterdidaiused as a
files = {n: (Path(sys.argv[3]) / n).read_text(encoding="utf-8") for n in ("reguly.json", "woda.json")}
turns, _meta = a.compute(sys.argv[2], files, full=True, no_price_update=True, log=lambda m: None)
by = {}
for t in turns:
    day = a.ticks_to_local_day(a.parse_ticks(t["s"]))
    by[day] = by.get(day, 0) + float(t.get("h2o") or 0)
print(json.dumps({"total": sum(by.values()), "byDay": by}))
`;
  const agentOut = JSON.parse(execFileSync("python3", ["-I", "-c", py, agent, work, report], { encoding: "utf8" }).trim().split("\n").pop());
  const extOut = JSON.parse(execFileSync(process.execPath, [path.join(here, "out", "cli.js")], { encoding: "utf8" }));

  const rel = (a, b) => (Math.max(a, b) === 0 ? 0 : Math.abs(a - b) / Math.max(a, b));
  console.log(`agent:       ${agentOut.total.toFixed(3)} l`);
  console.log(`rozszerzenie: ${extOut.total.toFixed(3)} l  (${extOut.files} plików, ${extOut.ms} ms)`);
  const days = [...new Set([...Object.keys(agentOut.byDay), ...Object.keys(extOut.byDay)])].sort();
  let worst = 0;
  for (const day of days) {
    const a = agentOut.byDay[day] ?? 0, b = extOut.byDay[day] ?? 0;
    if (rel(a, b) > 0.001) console.log(`  ${day}: agent ${a.toFixed(3)} l, rozszerzenie ${b.toFixed(3)} l`);
    worst = Math.max(worst, rel(a, b));
  }
  const diff = rel(agentOut.total, extOut.total);
  console.log(`różnica sumy: ${(diff * 100).toFixed(4)}%, najgorszy dzień: ${(worst * 100).toFixed(4)}%`);
  process.exit(diff < 0.001 ? 0 : 1);
} finally {
  rmSync(work, { recursive: true, force: true });
}
