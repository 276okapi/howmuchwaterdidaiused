// The extension's counting from the command line, without VS Code:
//   node out/cli.js [--dir <projects dir>]   -> {"total":..., "today":..., "days":..., "byDay": {...}}
// Always counts from scratch (no saved state). Used by scripts/check-parity.mjs.
import path from "node:path";
import { emptyState, projectsDir, scan, totals } from "./usage/reader";
import { loadRates } from "./usage/store";

async function main() {
  const i = process.argv.indexOf("--dir");
  const dir = i > 0 ? process.argv[i + 1] : projectsDir();
  const { rates } = await loadRates(path.join(__dirname, "..", "media", "woda.json"));
  const state = emptyState(rates);
  const t0 = Date.now();
  await scan(state, rates, dir);
  const t = totals(state);
  console.log(JSON.stringify({ dir, ms: Date.now() - t0, files: Object.keys(state.files).length, ...t, byDay: state.days }));
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
