import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson, computeDayDigests, deduplicateTurns } from "../src/lib/turn-sync.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const unixAgent = path.resolve(here, "..", "..", "agent", "unix", "howmuchwaterdidaiused.py");

test("canonicalJson sorts nested keys deterministically", () => {
  const a = canonicalJson({ b: 2, a: 1, nested: { z: true, a: [1, { y: 2, x: 3 }] } });
  const b = canonicalJson({ nested: { a: [1, { x: 3, y: 2 }], z: true }, a: 1, b: 2 });
  assert.equal(a, b);
});

test("deduplicateTurns keeps last occurrence per (src, sid, started_at)", () => {
  const res = deduplicateTurns([
    { src: "claude-code", sid: "S1", s: "2026-11-25T10:00:00.000Z", e: "2026-11-25T10:00:10.000Z", o: 10 },
    { src: "claude-code", sid: "S1", s: "2026-11-25T10:00:00.000Z", e: "2026-11-25T10:00:30.000Z", o: 42 },
    { src: "cursor", sid: "S1", s: "2026-11-25T10:00:00.000Z", e: "2026-11-25T10:00:05.000Z", o: 5 },
  ]);
  assert.equal(res.duplicatesRemoved, 1);
  assert.equal(res.turns.length, 2);
  assert.equal(res.turns[0].o, 42);
});

test("computeDayDigests detects changes and matches Python agent digests", () => {
  const turns = [
    {
      src: "claude-code",
      sid: "S1",
      s: "2026-11-25T10:00:00.123Z",
      e: "2026-11-25T10:00:25.456Z",
      o: 70, in: 110, cr: 1000, cw: 200, a: 30, k: 1,
      p: "projekt-1a2b3c4d", x: "hello world", tw: "hello world",
    },
    {
      src: "cursor",
      sid: "S2",
      s: "2026-11-26T00:05:00.000Z",
      e: "2026-11-26T00:05:10.000Z",
      o: 5, in: 10, a: 10, p: "projB",
    },
  ];
  const jsDigests = computeDayDigests(turns);
  const changedDigests = computeDayDigests([{ ...turns[0], k: 2 }, turns[1]]);
  assert.notEqual(jsDigests["2026-11-25"], changedDigests["2026-11-25"]);
  assert.equal(jsDigests["2026-11-26"], changedDigests["2026-11-26"]);

  const pyCmd = process.platform === "win32" ? "python" : "python3";
  const pyOut = execFileSync(pyCmd, [
    "-c",
    `import importlib.util, json, sys; spec = importlib.util.spec_from_file_location("hmw", sys.argv[1]); mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); print(json.dumps(mod.compute_day_digests(json.loads(sys.argv[2]))))`,
    unixAgent,
    JSON.stringify(turns),
  ], { encoding: "utf8" });
  const pyDigests = JSON.parse(pyOut);
  assert.deepEqual(pyDigests, jsDigests);
});
