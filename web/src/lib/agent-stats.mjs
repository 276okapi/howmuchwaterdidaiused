// Shared agent metadata, prompt-share breakdowns, and consecutive-work streak math.
export const AGENT_META = {
  "claude-code": { id: "claude-code", label: "Claude Code", short: "Claude", color: "#d97757" },
  codex: { id: "codex", label: "Codex CLI", short: "Codex", color: "#10a37f" },
  antigravity: { id: "antigravity", label: "Antigravity", short: "Antigravity", color: "#1f8fd8" },
  cursor: { id: "cursor", label: "Cursor", short: "Cursor", color: "#6366f1" },
};

export const DEFAULT_STREAK_GAP_MS = 30 * 60 * 1000;

export function normalizeAgentSource(src) {
  if (typeof src !== "string" || !src.trim()) return "claude-code";
  return src.trim().toLowerCase();
}

export function agentInfo(src) {
  const id = normalizeAgentSource(src);
  if (AGENT_META[id]) return AGENT_META[id];
  const label = id.replace(/(^|-)([a-z])/g, (_, sep, ch) => (sep ? " " : "") + ch.toUpperCase());
  return { id, label, short: label, color: "#898781" };
}

/** Builds a sorted agent usage breakdown (`prompts` desc) with rounded percentages. */
export function buildAgentBreakdown(counts) {
  const entries = counts instanceof Map ? Array.from(counts.entries()) : Object.entries(counts || {});
  const merged = new Map();
  let total = 0;
  for (const [rawSrc, rawN] of entries) {
    const n = Number(rawN || 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    const src = normalizeAgentSource(rawSrc);
    merged.set(src, (merged.get(src) || 0) + n);
    total += n;
  }
  if (!total) return [];
  return Array.from(merged.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([src, prompts]) => ({
      src,
      prompts,
      pct: Math.round((prompts / total) * 100),
    }));
}

/**
 * Computes the longest continuous AI agent work streak (in seconds).
 * Expands active segments `g` (ignoring overnight permission waits) and merges intervals
 * separated by at most `maxGapMs` (default 30 min) without double-counting overlaps.
 */
export function computeMaxStreakSeconds(rows, maxGapMs = DEFAULT_STREAK_GAP_MS) {
  if (!Array.isArray(rows) || !rows.length) return 0;
  const intervals = [];
  for (const r of rows) {
    const startMs = typeof r.startMs === "number" ? r.startMs : Date.parse(String(r.s));
    if (!Number.isFinite(startMs)) continue;
    const activeS = Math.max(0, Number(r.activeS ?? r.a ?? 0) || 0);
    const segs = Array.isArray(r.segs) ? r.segs : Array.isArray(r.g) ? r.g : null;
    if (segs && segs.length) {
      let pushed = false;
      for (const seg of segs) {
        if (!Array.isArray(seg) || seg.length < 2) continue;
        const a = Number(seg[0]);
        const b = Number(seg[1]);
        if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) continue;
        intervals.push([startMs + a * 1000, startMs + b * 1000]);
        pushed = true;
      }
      if (pushed) continue;
    }
    intervals.push([startMs, startMs + activeS * 1000]);
  }
  if (!intervals.length) return 0;
  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  let bestMs = 0;
  let curStart = intervals[0][0];
  let curEnd = intervals[0][1];
  for (let i = 1; i < intervals.length; i++) {
    const [s, e] = intervals[i];
    if (s <= curEnd + maxGapMs) {
      if (e > curEnd) curEnd = e;
    } else {
      bestMs = Math.max(bestMs, curEnd - curStart);
      curStart = s;
      curEnd = e;
    }
  }
  bestMs = Math.max(bestMs, curEnd - curStart);
  return Math.max(0, Math.round(bestMs / 1000));
}

/** Sums active AI work time (in seconds) across all turns. */
export function computeTotalActiveSeconds(rows) {
  if (!Array.isArray(rows) || !rows.length) return 0;
  let total = 0;
  for (const r of rows) {
    const activeS = Number(r.activeS ?? r.a ?? 0);
    if (Number.isFinite(activeS) && activeS > 0) total += activeS;
  }
  return Math.round(total);
}
