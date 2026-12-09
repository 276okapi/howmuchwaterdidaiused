// Pure helpers for deterministic turn deduplication and per-day sync digests.
import crypto from "node:crypto";

const MAX_X_LEN = 1000;
const MAX_TW_LEN = 4000;

export function turnSource(t) {
  return typeof t?.src === "string" && t.src ? t.src : "claude-code";
}

/** Returns a recursively key-sorted copy so MySQL JSON and MariaDB LONGTEXT serialize identically. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return "{" + keys.map(k => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}

/** Keeps the last turn per (src, sid, started_at ms) so duplicate entries in one batch never double-write. */
export function deduplicateTurns(turns) {
  const seen = new Map();
  for (const t of turns) {
    const key = `${turnSource(t)}|${t.sid}|${Date.parse(String(t.s))}`;
    seen.set(key, t);
  }
  return {
    turns: Array.from(seen.values()),
    duplicatesRemoved: turns.length - seen.size,
  };
}

/** Deterministic ASCII line matching the Windows and Unix agents' digest calculation. */
export function turnDigestLine(t) {
  const src = turnSource(t);
  const sMs = Date.parse(String(t.s));
  const eMs = Date.parse(String(t.e));
  const xLen = typeof t.x === "string" ? Math.min(t.x.length, MAX_X_LEN) : 0;
  const twLen = typeof t.tw === "string" ? Math.min(t.tw.length, MAX_TW_LEN) : 0;
  const p = typeof t.p === "string" ? t.p.slice(0, 120) : "";
  return `${src}|${t.sid}|${sMs}|${eMs}|${Number(t.o ?? 0)}|${Number(t.in ?? 0)}|${Number(t.cr ?? 0)}|${Number(t.cw ?? 0)}|${Number(t.a ?? 0)}|${Number(t.k ?? 0)}|${p}|${xLen}|${twLen}`;
}

/** Per-UTC-day 16-char SHA-256 fingerprints so reinstalled agents skip unchanged historical days. */
export function computeDayDigests(turns) {
  const byDay = new Map();
  for (const t of turns) {
    const ms = Date.parse(String(t.s));
    if (!Number.isFinite(ms)) continue;
    const day = new Date(ms).toISOString().slice(0, 10);
    let list = byDay.get(day);
    if (!list) {
      list = [];
      byDay.set(day, list);
    }
    list.push(turnDigestLine(t));
  }
  const out = {};
  for (const day of Array.from(byDay.keys()).sort()) {
    const lines = byDay.get(day).sort();
    out[day] = crypto.createHash("sha256").update(lines.join("\n"), "utf8").digest("hex").slice(0, 16);
  }
  return out;
}
