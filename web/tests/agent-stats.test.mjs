import test from "node:test";
import assert from "node:assert/strict";
import { agentInfo, buildAgentBreakdown, computeMaxStreakSeconds, computeTotalActiveSeconds } from "../src/lib/agent-stats.mjs";

test("agentInfo resolves known and fallback agent metadata", () => {
  assert.equal(agentInfo("claude-code").label, "Claude Code");
  assert.equal(agentInfo("CURSOR").label, "Cursor");
  assert.equal(agentInfo("my-tool").label, "My Tool");
});

test("buildAgentBreakdown sorts descending by prompt count and calculates pct share", () => {
  const res = buildAgentBreakdown({ cursor: 3, "claude-code": 7, codex: 0 });
  assert.deepEqual(res, [
    { src: "claude-code", prompts: 7, pct: 70 },
    { src: "cursor", prompts: 3, pct: 30 },
  ]);
  assert.deepEqual(buildAgentBreakdown({}), []);
});

test("computeMaxStreakSeconds bridges <=30m gaps, breaks on >30m, and ignores overnight waits via segs", () => {
  const t0 = Date.parse("2026-12-01T10:00:00.000Z");
  const h = 3600 * 1000;
  const rows = [
    // 1h turn starting at 10:00 -> ends 11:00
    { startMs: t0, segs: [[0, 3600]] },
    // 10m later (11:10) -> 1h20m turn ends 12:30 -> merged streak = 2h30m = 9000s
    { startMs: t0 + h + 600_000, segs: [[0, 4800]] },
    // overlapping turn from another team member (11:30..12:15) doesn't double-count
    { startMs: t0 + 1.5 * h, segs: [[0, 2700]] },
    // 45m gap later (13:15) -> new streak of 30m, plus an overnight segment skipped properly
    { startMs: t0 + 3.25 * h, segs: [[0, 1800], [36000, 36600]] },
  ];
  assert.equal(computeMaxStreakSeconds(rows), 9000);
});

test("computeTotalActiveSeconds sums positive active durations", () => {
  assert.equal(computeTotalActiveSeconds([{ activeS: 120 }, { a: 480 }, { activeS: -5 }, {}]), 600);
  assert.equal(computeTotalActiveSeconds([]), 0);
});
