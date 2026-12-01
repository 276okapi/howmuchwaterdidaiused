// One version for everything that goes into a GitHub Release: the desktop app, the Windows
// installer and scripts, the Python webhook. agent/VERSION is the source of truth.
//
//   node agent/set-version.mjs 1.1.0    writes the version into every file below
//   node agent/set-version.mjs --check  fails when a file does not match agent/VERSION (CI)
//   node agent/set-version.mjs          prints the current version
//
// Release: set the version, commit, then push the tag v<version> (see README, "Wydania").
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION_FILE = path.join(repo, "agent", "VERSION");

// [file, regex with the version in group 2, how the version is written there]
const TARGETS = [
  ["agent/desktop/package.json", /^(\s*"version":\s*")([^"]+)(")/m, v => v],
  ["agent/windows/sync.ps1", /^(\$AgentVersion\s*=\s*')([^']+)(')/m, v => v],
  ["agent/windows/setup/Setup.cs", /^(\[assembly: AssemblyVersion\(")([^"]+)("\)\])/m, v => `${v}.0`],
  ["agent/unix/howmuchwaterdidaiused.py", /^(AGENT_VERSION\s*=\s*")([^"]+)(")/m, v => v],
  ["web/src/lib/agent.ts", /^(export const AGENT_VERSION\s*=\s*")([^"]+)(")/m, v => v],
];
const LOCK = "agent/desktop/package-lock.json";

const read = f => readFileSync(path.join(repo, f), "utf8");
const current = () => readFileSync(VERSION_FILE, "utf8").trim();

function found(file, re) {
  const m = read(file).match(re);
  if (!m) throw new Error(`${file}: version not found (${re})`);
  return m[2];
}

const arg = process.argv[2];

if (!arg) {
  console.log(current());
} else if (arg === "--check") {
  const v = current();
  let bad = 0;
  const rows = TARGETS.map(([file, re, fmt]) => [file, found(file, re), fmt(v)]);
  const lock = JSON.parse(read(LOCK));
  rows.push([LOCK, lock.version, v], [`${LOCK} (packages[""])`, lock.packages?.[""]?.version, v]);
  for (const [file, have, want] of rows) {
    const ok = have === want;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "BAD "} ${file}: ${have}${ok ? "" : ` (expected ${want})`}`);
  }
  if (bad) {
    console.error(`\n${bad} file(s) do not match agent/VERSION ${v}: run node agent/set-version.mjs ${v}`);
    process.exit(1);
  }
} else {
  const v = arg.replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(v)) {
    console.error(`Version must be MAJOR.MINOR.PATCH (e.g. 1.1.0), got "${arg}"`);
    process.exit(1);
  }
  writeFileSync(VERSION_FILE, v + "\n");
  for (const [file, re, fmt] of TARGETS) {
    const text = read(file);
    if (!re.test(text)) throw new Error(`${file}: version not found (${re})`);
    writeFileSync(path.join(repo, file), text.replace(re, `$1${fmt(v)}$3`));
  }
  // package-lock.json is written by npm as JSON.stringify(..., 2) + newline
  const lock = JSON.parse(read(LOCK));
  lock.version = v;
  if (lock.packages?.[""]) lock.packages[""].version = v;
  writeFileSync(path.join(repo, LOCK), JSON.stringify(lock, null, 2) + "\n");
  console.log(`Version ${v} written. Rebuild the Windows installer (agent/windows/setup/build-mono.sh or build.cmd),`);
  console.log(`commit, then: git tag v${v} && git push origin v${v}`);
}
